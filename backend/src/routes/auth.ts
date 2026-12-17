import { Router } from "express";
import { createHash, randomBytes } from "node:crypto";
import bcrypt from "bcrypt";
import { z } from "zod";
import { pool } from "../db.js";
import { signAccessToken } from "../security.js";

export const authRouter = Router();
const loginSchema = z.object({
  username: z.string().trim().min(1).max(100),
  password: z.string().min(1).max(200),
});
const attempts = new Map<string, { count: number; until: number }>();
const hashToken = (token: string): string =>
  createHash("sha256").update(token).digest("hex");
const issueRefreshToken = (): string => randomBytes(48).toString("base64url");

authRouter.post("/login", async (req, res, next) => {
  try {
    const parsed = loginSchema.safeParse(req.body);
    if (!parsed.success) {
      res
        .status(400)
        .json({
          success: false,
          error: {
            code: "VALIDATION_ERROR",
            message: "Usuario y contraseña son obligatorios",
            details: parsed.error.flatten(),
          },
        });
      return;
    }
    const ip = req.ip ?? "unknown";
    const now = Date.now();
    const previous = attempts.get(ip);
    if (previous && previous.until > now && previous.count >= 8) {
      res
        .status(429)
        .json({
          success: false,
          error: {
            code: "TOO_MANY_ATTEMPTS",
            message: "Demasiados intentos. Espera unos minutos.",
          },
        });
      return;
    }
    const result = await pool.query<{
      id: string;
      business_id: string;
      username: string;
      password_hash: string;
      role: "ADMIN" | "WORKER";
      is_active: boolean;
      employee_id: string | null;
    }>(
      `SELECT u.id,u.business_id,u.username,u.password_hash,u.role,u.is_active,e.id AS employee_id FROM users u LEFT JOIN employees e ON e.user_id=u.id WHERE lower(u.username)=lower($1) LIMIT 1`,
      [parsed.data.username],
    );
    const user = result.rows[0];
    const valid =
      user &&
      user.is_active &&
      (await bcrypt.compare(parsed.data.password, user.password_hash));
    if (!valid || !user) {
      const nextCount =
        previous && previous.until > now ? previous.count + 1 : 1;
      attempts.set(ip, { count: nextCount, until: now + 15 * 60_000 });
      res
        .status(401)
        .json({
          success: false,
          error: {
            code: "INVALID_CREDENTIALS",
            message: "Usuario o contraseña incorrectos",
          },
        });
      return;
    }
    attempts.delete(ip);
    await pool.query("UPDATE users SET last_login_at=now() WHERE id=$1", [
      user.id,
    ]);
    const refreshToken = issueRefreshToken();
    await pool.query(
      `INSERT INTO refresh_tokens(user_id,token_hash,expires_at) VALUES($1,$2,now()+interval '30 days')`,
      [user.id, hashToken(refreshToken)],
    );
    const accessToken = signAccessToken({
      userId: user.id,
      businessId: user.business_id,
      role: user.role,
      ...(user.employee_id ? { employeeId: user.employee_id } : {}),
    });
    res.json({
      success: true,
      data: {
        accessToken,
        tokenType: "Bearer",
        expiresIn: "15m",
        refreshToken,
        user: { id: user.id, username: user.username, role: user.role },
      },
    });
  } catch (error) {
    next(error);
  }
});
authRouter.post("/refresh", async (req, res, next) => {
  const parsed = z
    .object({ refreshToken: z.string().min(40).max(200) })
    .safeParse(req.body);
  if (!parsed.success) {
    res
      .status(400)
      .json({
        success: false,
        error: { code: "VALIDATION_ERROR", message: "Refresh token requerido" },
      });
    return;
  }
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const found = await client.query<{
      id: string;
      user_id: string;
      username: string;
      business_id: string;
      role: "ADMIN" | "WORKER";
      is_active: boolean;
      employee_id: string | null;
    }>(
      `SELECT rt.id,rt.user_id,u.username,u.business_id,u.role,u.is_active,e.id employee_id FROM refresh_tokens rt JOIN users u ON u.id=rt.user_id LEFT JOIN employees e ON e.user_id=u.id WHERE rt.token_hash=$1 AND rt.revoked_at IS NULL AND rt.expires_at>now() FOR UPDATE OF rt`,
      [hashToken(parsed.data.refreshToken)],
    );
    const row = found.rows[0];
    if (!row || !row.is_active) {
      await client.query("ROLLBACK");
      res
        .status(401)
        .json({
          success: false,
          error: {
            code: "INVALID_REFRESH_TOKEN",
            message: "La sesión venció; inicia sesión nuevamente",
          },
        });
      return;
    }
    const refreshToken = issueRefreshToken();
    const inserted = await client.query<{ id: string }>(
      `INSERT INTO refresh_tokens(user_id,token_hash,expires_at) VALUES($1,$2,now()+interval '30 days') RETURNING id`,
      [row.user_id, hashToken(refreshToken)],
    );
    await client.query(
      "UPDATE refresh_tokens SET revoked_at=now(),replaced_by=$2 WHERE id=$1",
      [row.id, inserted.rows[0]!.id],
    );
    await client.query("COMMIT");
    const accessToken = signAccessToken({
      userId: row.user_id,
      businessId: row.business_id,
      role: row.role,
      ...(row.employee_id ? { employeeId: row.employee_id } : {}),
    });
    res.json({
      success: true,
      data: {
        accessToken,
        refreshToken,
        tokenType: "Bearer",
        expiresIn: "15m",
        user: { id: row.user_id, username: row.username, role: row.role },
      },
    });
  } catch (error) {
    await client.query("ROLLBACK");
    next(error);
  } finally {
    client.release();
  }
});
authRouter.post("/logout", async (req, res, next) => {
  const parsed = z
    .object({ refreshToken: z.string().min(40).max(200) })
    .safeParse(req.body);
  if (parsed.success) {
    try {
      await pool.query(
        "UPDATE refresh_tokens SET revoked_at=now() WHERE token_hash=$1 AND revoked_at IS NULL",
        [hashToken(parsed.data.refreshToken)],
      );
    } catch (error) {
      next(error);
      return;
    }
  }
  res.json({ success: true, data: { loggedOut: true } });
});
