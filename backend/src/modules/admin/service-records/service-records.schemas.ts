import { z } from "zod";
import { moneySchema } from "../../../shared/validation/money.schema.js";

export const recordInput = z.object({
  employeeId: z.string().uuid(),
  serviceId: z.string().uuid(),
  performedAt: z.string().datetime().optional(),
  amountCharged: moneySchema,
  paymentMethod: z.enum(["CASH", "TRANSFER", "OTHER"]),
  notes: z.string().max(1000).optional(),
});


export const cancellationInput = z.object({ reason: z.string().trim().min(3).max(500) });
