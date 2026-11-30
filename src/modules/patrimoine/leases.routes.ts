import { Router } from "express";
import { authenticate } from "../../middlewares/authenticate.middleware";
import { authorize } from "../../middlewares/authorize.middleware";
import { validate } from "../../middlewares/validate.middleware";
import { createLease, getLease, listLeases, terminateLease } from "./leases.controller";
import { createLeaseSchema, terminateLeaseSchema } from "./schemas/leases.schemas";

const router = Router();

router.use(authenticate, authorize("BAILLEUR"));

router.get("/", listLeases);
router.post("/", validate(createLeaseSchema), createLease);
router.get("/:id", getLease);
router.post("/:id/terminate", validate(terminateLeaseSchema), terminateLease);

export default router;