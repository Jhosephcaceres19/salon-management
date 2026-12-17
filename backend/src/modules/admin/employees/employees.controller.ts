import type { RequestHandler } from "express";
import bcrypt from "bcrypt";
import { pool } from "../../../infrastructure/database/pool.js";
import { employeeInput, employeePatch } from "./employees.schemas.js";
export const listEmployees: RequestHandler = async (req, res, next) => {
  try {
    const r = await pool.query(
      `SELECT e.id,e.full_name,e.phone,e.specialty,e.is_active,u.username,(SELECT commission_percent::text FROM commission_history c WHERE c.employee_id=e.id ORDER BY effective_from DESC LIMIT 1) commission_percent FROM employees e JOIN users u ON u.id=e.user_id WHERE e.business_id=$1 ORDER BY e.full_name`,
      [req.auth!.businessId],
    );
    res.json({ success: true, data: r.rows });
  } catch (error) {
    next(error);
  }
};

export const createEmployee: RequestHandler = async (req, res, next) => {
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
};

export const updateEmployee: RequestHandler = async (req, res, next) => {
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
};
