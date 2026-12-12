import { Router } from "express";
import { authMiddleware } from "../middleware/auth.middleware";
import { adminMiddleware } from "../middleware/admin.middleware";
import { asyncHandler } from "../utils/asyncHandler";
import {
  downloadSamGovCsv,
  getSamGovList,
  patchSamGovLead,
  postSamGovEnrichBatch,
  postSamGovEnrichSingle,
  postSamGovSync,
} from "../controllers/samGov.controller";

const router = Router();

router.use(authMiddleware, adminMiddleware);

router.get("/", asyncHandler(getSamGovList));
router.post("/sync", asyncHandler(postSamGovSync));
router.post("/enrich-batch", asyncHandler(postSamGovEnrichBatch));
router.get("/export-csv", asyncHandler(downloadSamGovCsv));
router.post("/:id/enrich", asyncHandler(postSamGovEnrichSingle));
router.patch("/:id", asyncHandler(patchSamGovLead));

export default router;
