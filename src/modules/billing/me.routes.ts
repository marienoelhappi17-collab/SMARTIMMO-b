import { Router } from "express";
import { authenticate } from "../../middlewares/authenticate.middleware";
import { authorize } from "../../middlewares/authorize.middleware";
import { mySituation } from "./billing.controller";

const router = Router();

router.use(authenticate, authorize("LOCATAIRE"));
router.get("/situation", mySituation);

export default router;