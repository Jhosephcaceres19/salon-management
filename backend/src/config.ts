export function allowedOrigins(): string[] {
  const values = (
    process.env.CORS_ORIGINS ?? "http://localhost:5173,http://127.0.0.1:5173"
  )
    .split(",")
    .map((value) => value.trim())
    .filter(Boolean);
  const configuredServer = process.env.LOCAL_SERVER_URL;
  if (configuredServer) {
    try {
      const local = new URL(configuredServer);
      for (const port of ["3000", "5173"]) {
        const origin = new URL(local.origin);
        origin.port = port;
        values.push(origin.origin);
      }
    } catch {
      throw new Error("LOCAL_SERVER_URL debe ser una URL HTTP local válida");
    }
  }
  return [...new Set(values)];
}
