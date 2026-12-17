import { z } from "zod";

export const moneySchema = z.string().regex(/^\d{1,10}(\.\d{1,2})?$/);
