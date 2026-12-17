import { Router } from "express";
import { login, refreshSession, logout } from "./auth.controller.js";
export const router = Router();
router.post("/login", login);
router.post("/refresh", refreshSession);
router.post("/logout", logout);
