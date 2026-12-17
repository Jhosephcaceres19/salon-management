import { z } from "zod";
import { moneySchema } from "../../../shared/validation/money.schema.js";

export const settlementInput = z.object({
  employeeId: z.string().uuid(),
  periodStart: z.string().date(),
  periodEnd: z.string().date(),
});
export const paymentInput = z.object({
  amount: moneySchema,
  paymentMethod: z.enum(["CASH", "TRANSFER", "OTHER"]),
  reference: z.string().max(200).optional(),
});

