import type { NextFunction, Request, Response } from "express";
import jwt from "jsonwebtoken";

export type Role = "ADMIN" | "WORKER";
export type AuthUser = {
  userId: string;
  businessId: string;
  role: Role;
  employeeId?: string;
};
declare global {
  namespace Express {
    interface Request {
      auth?: AuthUser;
    }
  }
}

const secret = (() => {
  const configured = process.env.JWT_SECRET;
  if (!configured || configured.length < 32)
    throw new Error("JWT_SECRET debe tener al menos 32 caracteres");
  return configured;
})();
export function signAccessToken(user: AuthUser): string {
  return jwt.sign(user, secret, { expiresIn: 900 });
}
function isAuthUser(value: unknown): value is AuthUser {
  if (!value || typeof value !== "object") return false;
  const claims = value as Record<string, unknown>;
  return (
    typeof claims.userId === "string" &&
    typeof claims.businessId === "string" &&
    (claims.role === "ADMIN" || claims.role === "WORKER") &&
    (claims.employeeId === undefined || typeof claims.employeeId === "string")
  );
}
export function requireAuth(
  req: Request,
  res: Response,
  next: NextFunction,
): void {
  const token = req.get("authorization")?.match(/^Bearer (.+)$/i)?.[1];
  if (!token) {
    res
      .status(401)
      .json({
        success: false,
        error: {
          code: "UNAUTHENTICATED",
          message: "Inicia sesión para continuar",
        },
      });
    return;
  }
  try {
    const decoded: unknown = jwt.verify(token, secret);
    if (!isAuthUser(decoded)) throw new Error("claims inválidos");
    req.auth = decoded;
    next();
  } catch {
    res
      .status(401)
      .json({
        success: false,
        error: {
          code: "INVALID_TOKEN",
          message: "La sesión no es válida o venció",
        },
      });
  }
}
export function requireRole(...roles: Role[]) {
  return (req: Request, res: Response, next: NextFunction): void => {
    if (!req.auth || !roles.includes(req.auth.role)) {
      res
        .status(403)
        .json({
          success: false,
          error: {
            code: "FORBIDDEN",
            message: "No tienes permiso para esta operación",
          },
        });
      return;
    }
    next();
  };
}
