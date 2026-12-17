import { Router } from "express";
import bcrypt from "bcrypt";
import { z } from "zod";
import { pool } from "../db.js";
import { requireAuth, requireRole } from "../security.js";
import { emitBusiness, emitWorker } from "../realtime.js";

export const adminRouter = Router();
adminRouter.use(requireAuth, requireRole("ADMIN"));
const money = z.string().regex(/^\d{1,10}(\.\d{1,2})?$/);
const employeeInput = z.object({
  username: z.string().trim().min(3).max(100),
  password: z.string().min(10).max(200),
  fullName: z.string().trim().min(1).max(200),
  phone: z.string().trim().max(50).optional(),
  specialty: z.string().trim().max(100).optional(),
  commissionPercent: z.number().min(0).max(100),
});
const serviceInput = z.object({
  name: z.string().trim().min(1).max(150),
  description: z.string().trim().max(1000).optional(),
  suggestedPrice: money,
});
const recordInput = z.object({
  employeeId: z.string().uuid(),
  serviceId: z.string().uuid(),
  performedAt: z.string().datetime().optional(),
  amountCharged: money,
  paymentMethod: z.enum(["CASH", "TRANSFER", "OTHER"]),
  notes: z.string().max(1000).optional(),
});

adminRouter.get("/dashboard", async (req, res, next) => {
  try {
    const businessId = req.auth!.businessId;
    const result = await pool.query(
      `SELECT COALESCE(SUM(amount_charged) FILTER (WHERE performed_at::date=CURRENT_DATE AND status='ACTIVE'),0)::text AS today_revenue, COALESCE(SUM(amount_charged) FILTER (WHERE date_trunc('month',performed_at)=date_trunc('month',CURRENT_DATE) AND status='ACTIVE'),0)::text AS month_revenue, COALESCE(SUM(worker_commission) FILTER (WHERE status='ACTIVE'),0)::text AS commissions_total, COUNT(*) FILTER (WHERE performed_at::date=CURRENT_DATE AND status='ACTIVE')::int AS services_today FROM service_records WHERE business_id=$1`,
      [businessId],
    );
    res.json({ success: true, data: result.rows[0] });
  } catch (error) {
    next(error);
  }
});
adminRouter.get("/employees", async (req, res, next) => {
  try {
    const r = await pool.query(
      `SELECT e.id,e.full_name,e.phone,e.specialty,e.is_active,u.username,(SELECT commission_percent::text FROM commission_history c WHERE c.employee_id=e.id ORDER BY effective_from DESC LIMIT 1) commission_percent FROM employees e JOIN users u ON u.id=e.user_id WHERE e.business_id=$1 ORDER BY e.full_name`,
      [req.auth!.businessId],
    );
    res.json({ success: true, data: r.rows });
  } catch (error) {
    next(error);
  }
});
adminRouter.post("/employees", async (req, res, next) => {
  const parsed = employeeInput.safeParse(req.body);
  if (!parsed.success) {
    res
      .status(400)
      .json({
        success: false,
        error: {
          code: "VALIDATION_ERROR",
          message: "Datos de trabajador inválidos",
          details: parsed.error.flatten(),
        },
      });
    return;
  }
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const d = parsed.data;
    const user = await client.query<{ id: string }>(
      `INSERT INTO users(business_id,username,password_hash,role) VALUES($1,$2,$3,'WORKER') RETURNING id`,
      [req.auth!.businessId, d.username, await bcrypt.hash(d.password, 12)],
    );
    const employee = await client.query<{ id: string }>(
      `INSERT INTO employees(business_id,user_id,full_name,phone,specialty) VALUES($1,$2,$3,$4,$5) RETURNING id`,
      [
        req.auth!.businessId,
        user.rows[0]!.id,
        d.fullName,
        d.phone ?? null,
        d.specialty ?? null,
      ],
    );
    await client.query(
      `INSERT INTO commission_history(business_id,employee_id,commission_percent,changed_by) VALUES($1,$2,$3,$4)`,
      [
        req.auth!.businessId,
        employee.rows[0]!.id,
        d.commissionPercent,
        req.auth!.userId,
      ],
    );
    await client.query(
      `INSERT INTO audit_logs(business_id,actor_user_id,action,entity_type,entity_id) VALUES($1,$2,'employee.created','employee',$3)`,
      [req.auth!.businessId, req.auth!.userId, employee.rows[0]!.id],
    );
    await client.query("COMMIT");
    res
      .status(201)
      .json({
        success: true,
        data: { id: employee.rows[0]!.id, userId: user.rows[0]!.id },
      });
  } catch (error) {
    await client.query("ROLLBACK");
    next(error);
  } finally {
    client.release();
  }
});
adminRouter.get("/services", async (req, res, next) => {
  try {
    const r = await pool.query(
      "SELECT id,name,description,suggested_price::text,is_active FROM services WHERE business_id=$1 ORDER BY name",
      [req.auth!.businessId],
    );
    res.json({ success: true, data: r.rows });
  } catch (error) {
    next(error);
  }
});
adminRouter.post("/services", async (req, res, next) => {
  const parsed = serviceInput.safeParse(req.body);
  if (!parsed.success) {
    res
      .status(400)
      .json({
        success: false,
        error: {
          code: "VALIDATION_ERROR",
          message: "Datos de servicio inválidos",
          details: parsed.error.flatten(),
        },
      });
    return;
  }
  try {
    const d = parsed.data;
    const r = await pool.query(
      "INSERT INTO services(business_id,name,description,suggested_price) VALUES($1,$2,$3,$4) RETURNING id,name,suggested_price::text",
      [req.auth!.businessId, d.name, d.description ?? null, d.suggestedPrice],
    );
    res.status(201).json({ success: true, data: r.rows[0] });
  } catch (error) {
    next(error);
  }
});
adminRouter.post("/service-records", async (req, res, next) => {
  const parsed = recordInput.safeParse(req.body);
  if (!parsed.success) {
    res
      .status(400)
      .json({
        success: false,
        error: {
          code: "VALIDATION_ERROR",
          message: "Datos de servicio realizado inválidos",
          details: parsed.error.flatten(),
        },
      });
    return;
  }
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const d = parsed.data;
    const r = await client.query<{
      id: string;
      worker_commission: string;
      owner_amount: string;
    }>(
      `WITH selected AS (SELECT e.id employee_id,s.id service_id,s.name service_name,COALESCE((SELECT commission_percent FROM commission_history c WHERE c.employee_id=e.id AND c.effective_from<=COALESCE($5::timestamptz,now()) ORDER BY effective_from DESC LIMIT 1),0) worker_pct FROM employees e JOIN services s ON s.business_id=e.business_id WHERE e.id=$2 AND e.business_id=$1 AND e.is_active AND s.id=$3 AND s.is_active FOR UPDATE OF e,s), calc AS (SELECT *,round($4::numeric*worker_pct/100,2) worker_amount FROM selected) INSERT INTO service_records(business_id,employee_id,service_id,service_name_snapshot,performed_at,amount_charged,worker_percent_snapshot,owner_percent_snapshot,worker_commission,owner_amount,payment_method,notes,created_by) SELECT $1,employee_id,service_id,service_name,COALESCE($5::timestamptz,now()),$4,worker_pct,100-worker_pct,worker_amount,$4::numeric-worker_amount,$6,$7,$8 FROM calc RETURNING id,worker_commission::text,owner_amount::text`,
      [
        req.auth!.businessId,
        d.employeeId,
        d.serviceId,
        d.amountCharged,
        d.performedAt ?? null,
        d.paymentMethod,
        d.notes ?? null,
        req.auth!.userId,
      ],
    );
    if (!r.rows[0]) {
      await client.query("ROLLBACK");
      res
        .status(404)
        .json({
          success: false,
          error: {
            code: "EMPLOYEE_OR_SERVICE_NOT_FOUND",
            message: "Trabajador o servicio no existe o está inactivo",
          },
        });
      return;
    }
    await client.query(
      `INSERT INTO audit_logs(business_id,actor_user_id,action,entity_type,entity_id) VALUES($1,$2,'service.created','service_record',$3)`,
      [req.auth!.businessId, req.auth!.userId, r.rows[0].id],
    );
    await client.query("COMMIT");
    emitBusiness(req.auth!.businessId, "service:created", r.rows[0]);
    emitBusiness(req.auth!.businessId, "dashboard:updated", {});
    emitWorker(d.employeeId, "service:created", {
      id: r.rows[0]!.id,
      commission: r.rows[0]!.worker_commission,
    });
    res.status(201).json({ success: true, data: r.rows[0] });
  } catch (error) {
    await client.query("ROLLBACK");
    next(error);
  } finally {
    client.release();
  }
});

const employeePatch = z
  .object({
    fullName: z.string().trim().min(1).max(200).optional(),
    phone: z.string().trim().max(50).nullable().optional(),
    specialty: z.string().trim().max(100).nullable().optional(),
    isActive: z.boolean().optional(),
    commissionPercent: z.number().min(0).max(100).optional(),
  })
  .refine((v) => Object.keys(v).length > 0);
adminRouter.patch("/employees/:id", async (req, res, next) => {
  const parsed = employeePatch.safeParse(req.body);
  if (!parsed.success) {
    res
      .status(400)
      .json({
        success: false,
        error: {
          code: "VALIDATION_ERROR",
          message: "Cambios inválidos",
          details: parsed.error.flatten(),
        },
      });
    return;
  }
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const d = parsed.data;
    const found = await client.query<{ user_id: string }>(
      "SELECT user_id FROM employees WHERE id=$1 AND business_id=$2 FOR UPDATE",
      [req.params.id, req.auth!.businessId],
    );
    if (!found.rows[0]) {
      await client.query("ROLLBACK");
      res
        .status(404)
        .json({
          success: false,
          error: { code: "NOT_FOUND", message: "Trabajador no encontrado" },
        });
      return;
    }
    await client.query(
      `UPDATE employees SET full_name=COALESCE($3,full_name),phone=CASE WHEN $4::boolean THEN $5 ELSE phone END,specialty=CASE WHEN $6::boolean THEN $7 ELSE specialty END,is_active=COALESCE($8,is_active),updated_at=now() WHERE id=$1 AND business_id=$2`,
      [
        req.params.id,
        req.auth!.businessId,
        d.fullName,
        d.phone !== undefined,
        d.phone ?? null,
        d.specialty !== undefined,
        d.specialty ?? null,
        d.isActive ?? null,
      ],
    );
    if (d.isActive !== undefined)
      await client.query(
        "UPDATE users SET is_active=$2,updated_at=now() WHERE id=$1",
        [found.rows[0].user_id, d.isActive],
      );
    if (d.commissionPercent !== undefined)
      await client.query(
        "INSERT INTO commission_history(business_id,employee_id,commission_percent,changed_by) VALUES($1,$2,$3,$4)",
        [
          req.auth!.businessId,
          req.params.id,
          d.commissionPercent,
          req.auth!.userId,
        ],
      );
    await client.query(
      `INSERT INTO audit_logs(business_id,actor_user_id,action,entity_type,entity_id) VALUES($1,$2,'employee.updated','employee',$3)`,
      [req.auth!.businessId, req.auth!.userId, req.params.id],
    );
    await client.query("COMMIT");
    res.json({ success: true, data: { id: req.params.id, updated: true } });
  } catch (error) {
    await client.query("ROLLBACK");
    next(error);
  } finally {
    client.release();
  }
});
const servicePatch = z
  .object({
    name: z.string().trim().min(1).max(150).optional(),
    description: z.string().trim().max(1000).nullable().optional(),
    suggestedPrice: money.optional(),
    isActive: z.boolean().optional(),
  })
  .refine((v) => Object.keys(v).length > 0);
adminRouter.patch("/services/:id", async (req, res, next) => {
  const parsed = servicePatch.safeParse(req.body);
  if (!parsed.success) {
    res
      .status(400)
      .json({
        success: false,
        error: {
          code: "VALIDATION_ERROR",
          message: "Cambios inválidos",
          details: parsed.error.flatten(),
        },
      });
    return;
  }
  try {
    const d = parsed.data;
    const r = await pool.query(
      `UPDATE services SET name=COALESCE($3,name),description=CASE WHEN $4::boolean THEN $5 ELSE description END,suggested_price=COALESCE($6,suggested_price),is_active=COALESCE($7,is_active),updated_at=now() WHERE id=$1 AND business_id=$2 RETURNING id,name,is_active`,
      [
        req.params.id,
        req.auth!.businessId,
        d.name,
        d.description !== undefined,
        d.description ?? null,
        d.suggestedPrice ?? null,
        d.isActive ?? null,
      ],
    );
    if (!r.rows[0]) {
      res
        .status(404)
        .json({
          success: false,
          error: { code: "NOT_FOUND", message: "Servicio no encontrado" },
        });
      return;
    }
    await pool.query(
      `INSERT INTO audit_logs(business_id,actor_user_id,action,entity_type,entity_id) VALUES($1,$2,'service.updated','service',$3)`,
      [req.auth!.businessId, req.auth!.userId, req.params.id],
    );
    res.json({ success: true, data: r.rows[0] });
  } catch (error) {
    next(error);
  }
});

adminRouter.get("/service-records", async (req, res, next) => {
  try {
    const r = await pool.query(
      `SELECT sr.id,sr.employee_id,sr.service_name_snapshot,sr.performed_at,sr.amount_charged::text,sr.worker_percent_snapshot::text,sr.worker_commission::text,sr.owner_amount::text,sr.payment_method,sr.status,e.full_name FROM service_records sr JOIN employees e ON e.id=sr.employee_id WHERE sr.business_id=$1 ORDER BY sr.performed_at DESC LIMIT 100`,
      [req.auth!.businessId],
    );
    res.json({ success: true, data: r.rows });
  } catch (error) {
    next(error);
  }
});
adminRouter.post("/service-records/:id/cancel", async (req, res, next) => {
  const parsed = z
    .object({ reason: z.string().trim().min(3).max(500) })
    .safeParse(req.body);
  if (!parsed.success) {
    res
      .status(400)
      .json({
        success: false,
        error: {
          code: "VALIDATION_ERROR",
          message: "Indica el motivo de anulación",
        },
      });
    return;
  }
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const existing = await client.query<{ id: string; employee_id: string }>(
      `SELECT id,employee_id FROM service_records WHERE business_id=$1 AND id=$2 AND status='ACTIVE' FOR UPDATE`,
      [req.auth!.businessId, req.params.id],
    );
    if (!existing.rows[0]) {
      await client.query("ROLLBACK");
      res
        .status(404)
        .json({
          success: false,
          error: {
            code: "NOT_FOUND",
            message: "Registro activo no encontrado",
          },
        });
      return;
    }
    const settled = await client.query(
      "SELECT 1 FROM settlement_items WHERE service_record_id=$1",
      [req.params.id],
    );
    if (settled.rows[0]) {
      await client.query("ROLLBACK");
      res
        .status(409)
        .json({
          success: false,
          error: {
            code: "ALREADY_SETTLED",
            message:
              "No se puede anular una comisión incluida en una liquidación",
          },
        });
      return;
    }
    await client.query(
      `UPDATE service_records SET status='CANCELLED',cancellation_reason=$3,cancelled_by=$4,cancelled_at=now(),updated_at=now() WHERE business_id=$1 AND id=$2`,
      [
        req.auth!.businessId,
        req.params.id,
        parsed.data.reason,
        req.auth!.userId,
      ],
    );
    await client.query(
      `INSERT INTO audit_logs(business_id,actor_user_id,action,entity_type,entity_id,details) VALUES($1,$2,'service.cancelled','service_record',$3,jsonb_build_object('reason',$4))`,
      [
        req.auth!.businessId,
        req.auth!.userId,
        req.params.id,
        parsed.data.reason,
      ],
    );
    await client.query("COMMIT");
    emitBusiness(req.auth!.businessId, "service:cancelled", {
      id: req.params.id,
    });
    emitBusiness(req.auth!.businessId, "dashboard:updated", {});
    emitWorker(existing.rows[0].employee_id, "service:cancelled", {
      id: req.params.id,
    });
    res.json({
      success: true,
      data: { id: req.params.id, status: "CANCELLED" },
    });
  } catch (error) {
    await client.query("ROLLBACK");
    next(error);
  } finally {
    client.release();
  }
});
const settlementInput = z.object({
  employeeId: z.string().uuid(),
  periodStart: z.string().date(),
  periodEnd: z.string().date(),
});
adminRouter.get("/settlements", async (req, res, next) => {
  try {
    const r = await pool.query(
      `SELECT st.id,st.employee_id,e.full_name,st.period_start,st.period_end,st.commission_total::text,st.advances_total::text,st.amount_paid::text,st.status FROM settlements st JOIN employees e ON e.id=st.employee_id WHERE st.business_id=$1 ORDER BY st.created_at DESC LIMIT 100`,
      [req.auth!.businessId],
    );
    res.json({ success: true, data: r.rows });
  } catch (error) {
    next(error);
  }
});
adminRouter.post("/settlements", async (req, res, next) => {
  const parsed = settlementInput.safeParse(req.body);
  if (!parsed.success) {
    res
      .status(400)
      .json({
        success: false,
        error: {
          code: "VALIDATION_ERROR",
          message: "Datos del período inválidos",
          details: parsed.error.flatten(),
        },
      });
    return;
  }
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const d = parsed.data;
    const records = await client.query<{
      id: string;
      worker_commission: string;
    }>(
      `SELECT sr.id,sr.worker_commission::text FROM service_records sr WHERE sr.business_id=$1 AND sr.employee_id=$2 AND sr.status='ACTIVE' AND sr.performed_at::date BETWEEN $3::date AND $4::date AND NOT EXISTS(SELECT 1 FROM settlement_items si WHERE si.service_record_id=sr.id) ORDER BY sr.performed_at FOR UPDATE`,
      [req.auth!.businessId, d.employeeId, d.periodStart, d.periodEnd],
    );
    const exists = await client.query<{ id: string }>(
      "SELECT id FROM employees WHERE id=$1 AND business_id=$2 AND is_active FOR UPDATE",
      [d.employeeId, req.auth!.businessId],
    );
    if (!exists.rows[0]) {
      await client.query("ROLLBACK");
      res
        .status(404)
        .json({
          success: false,
          error: {
            code: "EMPLOYEE_NOT_FOUND",
            message: "Trabajador no encontrado o inactivo",
          },
        });
      return;
    }
    if (!records.rows.length) {
      await client.query("ROLLBACK");
      res
        .status(409)
        .json({
          success: false,
          error: {
            code: "NO_PENDING_SERVICES",
            message: "No hay comisiones pendientes para ese período",
          },
        });
      return;
    }
    const cents = records.rows.reduce((sum, row) => {
      const [whole, fraction = ""] = row.worker_commission.split(".");
      return (
        sum + BigInt(whole!) * 100n + BigInt((fraction + "00").slice(0, 2))
      );
    }, 0n);
    const total = `${cents / 100n}.${String(cents % 100n).padStart(2, "0")}`;
    const created = await client.query<{ id: string }>(
      "INSERT INTO settlements(business_id,employee_id,period_start,period_end,commission_total,created_by) VALUES($1,$2,$3,$4,$5,$6) RETURNING id",
      [
        req.auth!.businessId,
        d.employeeId,
        d.periodStart,
        d.periodEnd,
        total,
        req.auth!.userId,
      ],
    );
    for (const row of records.rows)
      await client.query(
        "INSERT INTO settlement_items(settlement_id,service_record_id,commission_amount) VALUES($1,$2,$3)",
        [created.rows[0]!.id, row.id, row.worker_commission],
      );
    await client.query(
      `INSERT INTO audit_logs(business_id,actor_user_id,action,entity_type,entity_id) VALUES($1,$2,'settlement.created','settlement',$3)`,
      [req.auth!.businessId, req.auth!.userId, created.rows[0]!.id],
    );
    await client.query("COMMIT");
    emitBusiness(req.auth!.businessId, "settlement:created", {
      id: created.rows[0]!.id,
    });
    emitWorker(d.employeeId, "settlement:created", {
      id: created.rows[0]!.id,
      amount: total,
    });
    res
      .status(201)
      .json({
        success: true,
        data: {
          id: created.rows[0]!.id,
          commissionTotal: total,
          serviceCount: records.rows.length,
        },
      });
  } catch (error) {
    await client.query("ROLLBACK");
    next(error);
  } finally {
    client.release();
  }
});
const paymentInput = z.object({
  amount: money,
  paymentMethod: z.enum(["CASH", "TRANSFER", "OTHER"]),
  reference: z.string().max(200).optional(),
});
adminRouter.post("/settlements/:id/payments", async (req, res, next) => {
  const parsed = paymentInput.safeParse(req.body);
  if (!parsed.success) {
    res
      .status(400)
      .json({
        success: false,
        error: {
          code: "VALIDATION_ERROR",
          message: "Datos de pago inválidos",
          details: parsed.error.flatten(),
        },
      });
    return;
  }
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const d = parsed.data;
    const found = await client.query<{
      id: string;
      employee_id: string;
      commission_total: string;
      advances_total: string;
      amount_paid: string;
    }>(
      `SELECT id,employee_id,commission_total::text,advances_total::text,amount_paid::text FROM settlements WHERE id=$1 AND business_id=$2 FOR UPDATE`,
      [req.params.id, req.auth!.businessId],
    );
    const s = found.rows[0];
    if (!s) {
      await client.query("ROLLBACK");
      res
        .status(404)
        .json({
          success: false,
          error: {
            code: "SETTLEMENT_NOT_FOUND",
            message: "Liquidación no encontrada",
          },
        });
      return;
    }
    const toCents = (v: string) => {
      const [a, b = ""] = v.split(".");
      return BigInt(a!) * 100n + BigInt((b + "00").slice(0, 2));
    };
    const nextPaid = toCents(s.amount_paid) + toCents(d.amount);
    const due = toCents(s.commission_total) - toCents(s.advances_total);
    if (nextPaid > due) {
      await client.query("ROLLBACK");
      res
        .status(400)
        .json({
          success: false,
          error: {
            code: "PAYMENT_EXCEEDS_BALANCE",
            message: "El pago supera el saldo de la liquidación",
          },
        });
      return;
    }
    const status = nextPaid === due ? "PAID" : "PARTIAL";
    await client.query(
      "INSERT INTO payments(business_id,settlement_id,amount,payment_method,reference,recorded_by) VALUES($1,$2,$3,$4,$5,$6)",
      [
        req.auth!.businessId,
        s.id,
        d.amount,
        d.paymentMethod,
        d.reference ?? null,
        req.auth!.userId,
      ],
    );
    await client.query(
      "UPDATE settlements SET amount_paid=$2,status=$3,updated_at=now() WHERE id=$1",
      [
        s.id,
        `${nextPaid / 100n}.${String(nextPaid % 100n).padStart(2, "0")}`,
        status,
      ],
    );
    await client.query(
      `INSERT INTO audit_logs(business_id,actor_user_id,action,entity_type,entity_id) VALUES($1,$2,'settlement.paid','settlement',$3)`,
      [req.auth!.businessId, req.auth!.userId, s.id],
    );
    await client.query("COMMIT");
    const paid = `${toCents(d.amount) / 100n}.${String(toCents(d.amount) % 100n).padStart(2, "0")}`;
    emitBusiness(req.auth!.businessId, "settlement:paid", { id: s.id, status });
    emitWorker(s.employee_id, "settlement:paid", {
      id: s.id,
      status,
      amount: paid,
    });
    res
      .status(201)
      .json({
        success: true,
        data: { settlementId: s.id, amountPaid: paid, status },
      });
  } catch (error) {
    await client.query("ROLLBACK");
    next(error);
  } finally {
    client.release();
  }
});
