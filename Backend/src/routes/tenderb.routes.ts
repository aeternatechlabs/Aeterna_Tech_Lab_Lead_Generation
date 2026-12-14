import { Router } from "express";
import { authMiddleware } from "../middleware/auth.middleware";
import { adminMiddleware } from "../middleware/admin.middleware";
import { asyncHandler } from "../utils/asyncHandler";
import {
  downloadTenderbCsv,
  getTenderbList,
  patchTenderbLead,
  postTenderbEnrichBatch,
  postTenderbEnrichSingle,
  postTenderbSync,
} from "../controllers/tenderb.controller";

const router = Router();

router.use(authMiddleware, adminMiddleware);

router.get("/", asyncHandler(getTenderbList));
router.post("/sync", asyncHandler(postTenderbSync));
router.post("/enrich-batch", asyncHandler(postTenderbEnrichBatch));
router.get("/export-csv", asyncHandler(downloadTenderbCsv));
router.post("/:id/enrich", asyncHandler(postTenderbEnrichSingle));
router.patch("/:id", asyncHandler(patchTenderbLead));

export default router;
