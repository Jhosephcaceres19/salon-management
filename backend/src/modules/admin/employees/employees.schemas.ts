import { z } from "zod";

export const employeeInput = z.object({
  username: z.string().trim().min(3).max(100),
  password: z.string().min(10).max(200),
  fullName: z.string().trim().min(1).max(200),
  phone: z.string().trim().max(50).optional(),
  specialty: z.string().trim().max(100).optional(),
  commissionPercent: z.number().min(0).max(100),
});
export const employeePatch = z.object({
  fullName: z.string().trim().min(1).max(200).optional(),
  phone: z.string().trim().max(50).nullable().optional(),
  specialty: z.string().trim().max(100).nullable().optional(),
  isActive: z.boolean().optional(),
  commissionPercent: z.number().min(0).max(100).optional(),
}).refine((value) => Object.keys(value).length > 0);

