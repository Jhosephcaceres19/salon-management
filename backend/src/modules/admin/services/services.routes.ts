import { Router } from "express";
import { listServices, createService, updateService } from "./services.controller.js";
export const router = Router();
router.get("/", listServices);
router.post("/", createService);
router.patch("/:id", updateService);
