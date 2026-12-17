import { Router } from "express";
import { listSettlements, createSettlement, recordSettlementPayment } from "./settlements.controller.js";
export const router = Router();
router.get("/", listSettlements);
router.post("/", createSettlement);
router.post("/:id/payments", recordSettlementPayment);
