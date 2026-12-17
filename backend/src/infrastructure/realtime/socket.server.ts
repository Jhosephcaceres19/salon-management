import type { Server as HttpServer } from "node:http";
import { Server } from "socket.io";
import jwt from "jsonwebtoken";
import type { AuthUser } from "../../shared/security/auth.middleware.js";
import { allowedOrigins } from "../../config/network.js";

let socketServer: Server | undefined;
export function attachRealtime(server: HttpServer): Server {
  const secret = process.env.JWT_SECRET;
  if (!secret) throw new Error("JWT_SECRET es obligatorio para Socket.IO");
  socketServer = new Server(server, {
    cors: { origin: allowedOrigins(), credentials: true },
  });
  socketServer.use((socket, next) => {
    try {
      const token = socket.handshake.auth.token;
      if (typeof token !== "string") return next(new Error("unauthorized"));
      const claims: unknown = jwt.verify(token, secret);
      if (!claims || typeof claims !== "object")
        return next(new Error("unauthorized"));
      const value = claims as Record<string, unknown>;
      if (
        typeof value.userId !== "string" ||
        typeof value.businessId !== "string" ||
        (value.role !== "ADMIN" && value.role !== "WORKER")
      )
        return next(new Error("unauthorized"));
      socket.data.user = value as AuthUser;
      next();
    } catch {
      next(new Error("unauthorized"));
    }
  });
  socketServer.on("connection", (socket) => {
    const user = socket.data.user as AuthUser;
    if (user.role === "ADMIN") socket.join(`business:${user.businessId}:admin`);
    if (user.role === "WORKER" && user.employeeId)
      socket.join(`worker:${user.employeeId}`);
  });
  return socketServer;
}
export function emitBusiness(
  businessId: string,
  event: string,
  payload: unknown,
): void {
  socketServer?.to(`business:${businessId}:admin`).emit(event, payload);
}
export function emitWorker(
  employeeId: string,
  event: string,
  payload: unknown,
): void {
  socketServer?.to(`worker:${employeeId}`).emit(event, payload);
}
