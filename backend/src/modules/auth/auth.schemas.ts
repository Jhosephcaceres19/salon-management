import { z } from "zod";

export const loginSchema = z.object({
  username: z.string().trim().min(1).max(100),
  password: z.string().min(1).max(200),
});
export const refreshTokenInput = z.object({ refreshToken: z.string().min(40).max(200) });
