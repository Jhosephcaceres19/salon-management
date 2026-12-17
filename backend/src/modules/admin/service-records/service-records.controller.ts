import type { RequestHandler } from "express";
import { pool } from "../../../infrastructure/database/pool.js";
import { cancellationInput, recordInput } from "./service-records.schemas.js";
import { emitBusiness, emitWorker } from "../../../infrastructure/realtime/socket.server.js";
export const createServiceRecord: RequestHandler = async (req, res, next) => {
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
};

export const listServiceRecords: RequestHandler = async (req, res, next) => {
  try {
    const r = await pool.query(
      `SELECT sr.id,sr.employee_id,sr.service_name_snapshot,sr.performed_at,sr.amount_charged::text,sr.worker_percent_snapshot::text,sr.worker_commission::text,sr.owner_amount::text,sr.payment_method,sr.status,e.full_name FROM service_records sr JOIN employees e ON e.id=sr.employee_id WHERE sr.business_id=$1 ORDER BY sr.performed_at DESC LIMIT 100`,
      [req.auth!.businessId],
    );
    res.json({ success: true, data: r.rows });
  } catch (error) {
    next(error);
  }
};

export const cancelServiceRecord: RequestHandler = async (req, res, next) => {
  const parsed = cancellationInput.safeParse(req.body);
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
};
