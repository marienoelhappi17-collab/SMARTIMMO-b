import { Router } from "express";
import { authenticate } from "../../middlewares/authenticate.middleware";
import { authorize } from "../../middlewares/authorize.middleware";
import { validate } from "../../middlewares/validate.middleware";
import {
  createBuilding,
  deleteBuilding,
  getBuilding,
  listBuildings,
  updateBuilding,
} from "./buildings.controller";
import { createUnit, listUnits } from "./units.controller";
import {
  createBuildingSchema,
  createUnitSchema,
  updateBuildingSchema,
} from "./schemas/patrimoine.schemas";

const router = Router();

// Toutes les routes sont réservées aux bailleurs
router.use(authenticate, authorize("BAILLEUR"));

router.get("/", listBuildings);
router.post("/", validate(createBuildingSchema), createBuilding);
router.get("/:id", getBuilding);
router.patch("/:id", validate(updateBuildingSchema), updateBuilding);
router.delete("/:id", deleteBuilding);

router.get("/:id/units", listUnits);
router.post("/:id/units", validate(createUnitSchema), createUnit);

export default router;