import { Router } from "express";
import { authMiddleware } from "../middleware/auth.middleware";
import { adminMiddleware } from "../middleware/admin.middleware";
import { asyncHandler } from "../utils/asyncHandler";
import {
  downloadManualLeadsCsv,
  downloadManualLeadsTemplate,
  getManualLeadsList,
  patchManualLead,
  postManualLead,
  postManualLeadEnrichBatch,
  postManualLeadEnrichSingle,
  postManualLeadsImportCsv,
  removeManualLead,
} from "../controllers/manualLead.controller";

const router = Router();

router.use(authMiddleware, adminMiddleware);

router.get("/", asyncHandler(getManualLeadsList));
router.post("/", asyncHandler(postManualLead));
router.post("/import-csv", asyncHandler(postManualLeadsImportCsv));
router.post("/enrich-batch", asyncHandler(postManualLeadEnrichBatch));
router.get("/export-csv", asyncHandler(downloadManualLeadsCsv));
router.get("/template-csv", asyncHandler(downloadManualLeadsTemplate));
router.post("/:id/enrich", asyncHandler(postManualLeadEnrichSingle));
router.patch("/:id", asyncHandler(patchManualLead));
router.delete("/:id", asyncHandler(removeManualLead));

export default router;
