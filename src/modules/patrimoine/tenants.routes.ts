import { Router } from "express";
import { authenticate } from "../../middlewares/authenticate.middleware";
import { authorize } from "../../middlewares/authorize.middleware";
import { validate } from "../../middlewares/validate.middleware";
import { getTenantSituation } from "../billing/billing.controller";
import {
  createTenant,
  getTenant,
  inviteTenant,
  listTenants,
  updateTenant,
} from "./tenants.controller";
import { createTenantSchema, updateTenantSchema } from "./schemas/tenants.schemas";

const router = Router();

router.use(authenticate, authorize("BAILLEUR"));

router.get("/", listTenants);
router.post("/", validate(createTenantSchema), createTenant);
router.get("/:id", getTenant);
router.get("/:id/situation", getTenantSituation);
router.patch("/:id", validate(updateTenantSchema), updateTenant);
router.post("/:id/invite", inviteTenant);

export default router;