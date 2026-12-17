import { Router } from "express";
import { pool } from "../db.js";
import { requireAuth, requireRole } from "../security.js";

export const workerRouter = Router();
workerRouter.use(requireAuth, requireRole("WORKER"));
workerRouter.get("/profile", (req, res) =>
  res.json({
    success: true,
    data: { userId: req.auth!.userId, employeeId: req.auth!.employeeId },
  }),
);
workerRouter.get("/services", async (req, res, next) => {
  try {
    const r = await pool.query(
      `SELECT id,service_name_snapshot,performed_at,amount_charged::text,worker_percent_snapshot::text,worker_commission::text,status FROM service_records WHERE business_id=$1 AND employee_id=$2 ORDER BY performed_at DESC LIMIT 100`,
      [req.auth!.businessId, req.auth!.employeeId],
    );
    res.json({ success: true, data: r.rows });
  } catch (error) {
    next(error);
  }
});
workerRouter.get("/commissions", async (req, res, next) => {
  try {
    const r = await pool.query(
      `SELECT COALESCE(SUM(sr.worker_commission) FILTER(WHERE sr.status='ACTIVE'),0)::text AS generated,COALESCE(SUM(si.commission_amount),0)::text AS settled FROM service_records sr LEFT JOIN settlement_items si ON si.service_record_id=sr.id WHERE sr.business_id=$1 AND sr.employee_id=$2`,
      [req.auth!.businessId, req.auth!.employeeId],
    );
    res.json({ success: true, data: r.rows[0] });
  } catch (error) {
    next(error);
  }
});
workerRouter.get("/settlements", async (req, res, next) => {
  try {
    const r = await pool.query(
      `SELECT id,period_start,period_end,commission_total::text,advances_total::text,amount_paid::text,status FROM settlements WHERE business_id=$1 AND employee_id=$2 ORDER BY created_at DESC LIMIT 100`,
      [req.auth!.businessId, req.auth!.employeeId],
    );
    res.json({ success: true, data: r.rows });
  } catch (error) {
    next(error);
  }
});
workerRouter.get("/dashboard", async (req, res, next) => {
  try {
    const r = await pool.query(
      `SELECT COALESCE(SUM(worker_commission) FILTER(WHERE status='ACTIVE' AND performed_at::date=CURRENT_DATE),0)::text AS commission_today,COUNT(*) FILTER(WHERE status='ACTIVE' AND performed_at::date=CURRENT_DATE)::int AS services_today FROM service_records WHERE business_id=$1 AND employee_id=$2`,
      [req.auth!.businessId, req.auth!.employeeId],
    );
    res.json({ success: true, data: r.rows[0] });
  } catch (error) {
    next(error);
  }
});
