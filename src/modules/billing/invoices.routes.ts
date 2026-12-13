import { Router } from "express";
import { authenticate } from "../../middlewares/authenticate.middleware";
import { authorize } from "../../middlewares/authorize.middleware";
import { validate } from "../../middlewares/validate.middleware";
import {
  createPayment,
  generateInvoices,
  listInvoices,
  remindInvoice,
} from "./billing.controller";
import { createPaymentSchema, generateInvoicesSchema } from "./schemas/billing.schemas";

const router = Router();

router.use(authenticate, authorize("BAILLEUR"));

router.post("/generate", validate(generateInvoicesSchema), generateInvoices);
router.get("/", listInvoices);
router.post("/:id/payments", validate(createPaymentSchema), createPayment);
router.post("/:id/remind", remindInvoice);

export default router;