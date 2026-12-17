import { Router } from "express";
import { getDashboard } from "./dashboard.controller.js";
export const router = Router();
router.get("/", getDashboard);
