import express from "express";
import cors from "cors";
import helmet from "helmet";
import { authRouter } from "./routes/auth.js";
import { adminRouter } from "./routes/admin.js";
import { workerRouter } from "./routes/worker.js";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { allowedOrigins } from "./config.js";

export const app = express();
app.disable("x-powered-by");
app.use(helmet());
const corsOrigins = allowedOrigins();
app.use(
  cors({
    origin: (origin, callback) =>
      callback(null, !origin || corsOrigins.includes(origin)),
    credentials: true,
  }),
);
app.use(express.json({ limit: "1mb" }));
app.get("/api/v1/health", (_req, res) =>
  res.json({ success: true, data: { status: "ok", service: "salon-api" } }),
);
app.use("/api/v1/auth", authRouter);
app.use("/api/v1/admin", adminRouter);
app.use("/api/v1/worker", workerRouter);
if (process.env.NODE_ENV === "production") {
  const frontendDist = resolve(
    dirname(fileURLToPath(import.meta.url)),
    "../../frontend/admin-web/dist",
  );
  app.use(express.static(frontendDist));
  app.get("/{*path}", (_req, res) =>
    res.sendFile(resolve(frontendDist, "index.html")),
  );
}
app.use((_req, res) =>
  res
    .status(404)
    .json({
      success: false,
      error: { code: "NOT_FOUND", message: "Recurso no encontrado" },
    }),
);
app.use(
  (
    error: unknown,
    _req: express.Request,
    res: express.Response,
    _next: express.NextFunction,
  ) => {
    console.error(error);
    res
      .status(500)
      .json({
        success: false,
        error: { code: "INTERNAL_ERROR", message: "Ocurrió un error interno" },
      });
  },
);
