import { Router } from "express";
import { authenticate } from "../../middlewares/authenticate.middleware";
import { authorize } from "../../middlewares/authorize.middleware";
import { validate } from "../../middlewares/validate.middleware";
import { deleteUnit, getUnit, updateUnit } from "./units.controller";
import { updateUnitSchema } from "./schemas/patrimoine.schemas";

const router = Router();

router.use(authenticate, authorize("BAILLEUR"));

router.get("/:id", getUnit);
router.patch("/:id", validate(updateUnitSchema), updateUnit);
router.delete("/:id", deleteUnit);

export default router;