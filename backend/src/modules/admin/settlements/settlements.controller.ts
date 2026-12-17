import type { RequestHandler } from "express";
import { pool } from "../../../infrastructure/database/pool.js";
import { settlementInput, paymentInput } from "./settlements.schemas.js";
import { emitBusiness, emitWorker } from "../../../infrastructure/realtime/socket.server.js";
export const listSettlements: RequestHandler = async (req, res, next) => {
  try {
    const r = await pool.query(
      `SELECT st.id,st.employee_id,e.full_name,st.period_start,st.period_end,st.commission_total::text,st.advances_total::text,st.amount_paid::text,st.status FROM settlements st JOIN employees e ON e.id=st.employee_id WHERE st.business_id=$1 ORDER BY st.created_at DESC LIMIT 100`,
      [req.auth!.businessId],
    );
    res.json({ success: true, data: r.rows });
  } catch (error) {
    next(error);
  }
};

export const createSettlement: RequestHandler = async (req, res, next) => {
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
};

export const recordSettlementPayment: RequestHandler = async (req, res, next) => {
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
};
