import "dotenv/config";
import bcrypt from "bcrypt";
import { pool } from "./infrastructure/database/pool.js";

const username = process.env.ADMIN_USERNAME?.trim();
const password = process.env.ADMIN_PASSWORD;
if (!username || username.length < 3 || !password || password.length < 12) {
  throw new Error(
    "Define ADMIN_USERNAME (mínimo 3 caracteres) y ADMIN_PASSWORD (mínimo 12) en el entorno para crear la cuenta inicial.",
  );
}
try {
  const existing = await pool.query<{ exists: boolean }>(
    `SELECT EXISTS(SELECT 1 FROM users WHERE role='ADMIN') AS exists`,
  );
  if (existing.rows[0]?.exists)
    throw new Error(
      "Ya existe un administrador; el asistente inicial no vuelve a crear cuentas.",
    );
  const business = await pool.query<{ id: string }>(
    "SELECT id FROM businesses ORDER BY created_at LIMIT 1",
  );
  const businessId = business.rows[0]?.id;
  if (!businessId)
    throw new Error("No hay un negocio; ejecuta primero las migraciones.");
  await pool.query(
    `INSERT INTO users(business_id,username,password_hash,role) VALUES($1,$2,$3,'ADMIN')`,
    [businessId, username, await bcrypt.hash(password, 12)],
  );
  console.log(
    "Cuenta administradora creada. Retira ADMIN_PASSWORD del entorno.",
  );
} finally {
  await pool.end();
}
