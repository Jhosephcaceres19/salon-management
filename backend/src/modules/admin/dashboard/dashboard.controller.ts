import type { RequestHandler } from "express";
import { pool } from "../../../infrastructure/database/pool.js";

export const getDashboard: RequestHandler = async (req, res, next) => {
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
};
