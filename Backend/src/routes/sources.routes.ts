import { Router } from "express";
import { authMiddleware } from "../middleware/auth.middleware";
import { adminMiddleware } from "../middleware/admin.middleware";
import { asyncHandler } from "../utils/asyncHandler";
import {
  getGoogleSheetsStatus,
  getSourceFreshness,
  importCsvDataset,
  listSources,
  refreshSourceMetadata,
  toggleSourceStatus,
  triggerGoogleSheetsSync,
  triggerLiveRefresh,
  triggerSourceSync,
} from "../controllers/sources.controller";

const router = Router();

router.use(authMiddleware, adminMiddleware);

router.get("/", asyncHandler(listSources));
router.get("/google-sheets/status", asyncHandler(getGoogleSheetsStatus));
router.post("/google-sheets/sync", asyncHandler(triggerGoogleSheetsSync));
router.post("/live-refresh", asyncHandler(triggerLiveRefresh));
router.get("/:code/freshness", asyncHandler(getSourceFreshness));
router.post("/:code/refresh-metadata", asyncHandler(refreshSourceMetadata));
router.patch("/:code/toggle", asyncHandler(toggleSourceStatus));
router.post("/:code/sync", asyncHandler(triggerSourceSync));
router.post("/import-csv", asyncHandler(importCsvDataset));

export default router;
