import { Router } from "express";
import { requireAuth, requireRole } from "../../shared/security/auth.middleware.js";
import { router as dashboardRouter } from "./dashboard/dashboard.routes.js";
import { router as employeesRouter } from "./employees/employees.routes.js";
import { router as servicesRouter } from "./services/services.routes.js";
import { router as serviceRecordsRouter } from "./service-records/service-records.routes.js";
import { router as settlementsRouter } from "./settlements/settlements.routes.js";

export const adminRouter = Router();
adminRouter.use(requireAuth, requireRole("ADMIN"));
adminRouter.use("/dashboard", dashboardRouter);
adminRouter.use("/employees", employeesRouter);
adminRouter.use("/services", servicesRouter);
adminRouter.use("/service-records", serviceRecordsRouter);
adminRouter.use("/settlements", settlementsRouter);
