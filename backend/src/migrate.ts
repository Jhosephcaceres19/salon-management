import "dotenv/config";
import { readdir, readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { pool } from "./infrastructure/database/pool.js";

const directory = join(
  dirname(fileURLToPath(import.meta.url)),
  "../migrations",
);
const client = await pool.connect();
try {
  await client.query(
    "CREATE TABLE IF NOT EXISTS schema_migrations (name text PRIMARY KEY, applied_at timestamptz NOT NULL DEFAULT now())",
  );
  const files = (await readdir(directory))
    .filter((name) => name.endsWith(".sql"))
    .sort();
  for (const name of files) {
    const exists = await client.query<{ name: string }>(
      "SELECT name FROM schema_migrations WHERE name=$1",
      [name],
    );
    if (exists.rows.length) continue;
    const sql = await readFile(join(directory, name), "utf8");
    await client.query(sql);
    await client.query("INSERT INTO schema_migrations(name) VALUES($1)", [
      name,
    ]);
    console.log(`Migración aplicada: ${name}`);
  }
} finally {
  client.release();
  await pool.end();
}
