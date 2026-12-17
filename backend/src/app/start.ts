import "dotenv/config";
import { createServer } from "node:http";
import { app } from "./create-app.js";
import { pool } from "../infrastructure/database/pool.js";
import { attachRealtime } from "../infrastructure/realtime/socket.server.js";

const port = Number(process.env.PORT ?? 3000);
const host = process.env.HOST ?? "0.0.0.0";
const httpServer = createServer(app);
attachRealtime(httpServer);

await pool.query("SELECT 1");
httpServer.listen(port, host, () =>
  console.log(`API local disponible en http://${host}:${port}/api/v1`),
);
for (const signal of ["SIGINT", "SIGTERM"] as const)
  process.on(signal, () =>
    httpServer.close(() => {
      void pool.end().finally(() => process.exit(0));
    }),
  );
