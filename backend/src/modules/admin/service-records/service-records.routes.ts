import { Router } from "express";
import { createServiceRecord, listServiceRecords, cancelServiceRecord } from "./service-records.controller.js";
export const router = Router();
router.post("/", createServiceRecord);
router.get("/", listServiceRecords);
router.post("/:id/cancel", cancelServiceRecord);
