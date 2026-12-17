import { z } from "zod";
import { moneySchema } from "../../../shared/validation/money.schema.js";

export const serviceInput = z.object({
  name: z.string().trim().min(1).max(150),
  description: z.string().trim().max(1000).optional(),
  suggestedPrice: moneySchema,
});
export const servicePatch = z.object({
  name: z.string().trim().min(1).max(150).optional(),
  description: z.string().trim().max(1000).nullable().optional(),
  suggestedPrice: moneySchema.optional(),
  isActive: z.boolean().optional(),
}).refine((value) => Object.keys(value).length > 0);

