import type { RequestHandler } from "express";
import { pool } from "../../../infrastructure/database/pool.js";
import { serviceInput, servicePatch } from "./services.schemas.js";
export const listServices: RequestHandler = async (req, res, next) => {
  try {
    const result = await pool.query(
      "SELECT id,name,description,suggested_price::text,is_active FROM services WHERE business_id=$1 ORDER BY name",
      [req.auth!.businessId],
    );
    res.json({ success: true, data: result.rows });
  } catch (error) { next(error); }
};

export const createService: RequestHandler = async (req, res, next) => {
  const parsed = serviceInput.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ success: false, error: { code: "VALIDATION_ERROR", message: "Datos de servicio inválidos", details: parsed.error.flatten() } });
    return;
  }
  try {
    const data = parsed.data;
    const result = await pool.query(
      "INSERT INTO services(business_id,name,description,suggested_price) VALUES($1,$2,$3,$4) RETURNING id,name,suggested_price::text",
      [req.auth!.businessId, data.name, data.description ?? null, data.suggestedPrice],
    );
    res.status(201).json({ success: true, data: result.rows[0] });
  } catch (error) { next(error); }
};

export const updateService: RequestHandler = async (req, res, next) => {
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
};
