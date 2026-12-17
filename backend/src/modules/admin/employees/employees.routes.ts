import { Router } from "express";
import { listEmployees, createEmployee, updateEmployee } from "./employees.controller.js";
export const router = Router();
router.get("/", listEmployees);
router.post("/", createEmployee);
router.patch("/:id", updateEmployee);
