import { Router } from "express";
import { authMiddleware } from "../middleware/auth.middleware";
import { adminMiddleware } from "../middleware/admin.middleware";
import { asyncHandler } from "../utils/asyncHandler";
import {
  downloadKpppCsv,
  downloadKpppCsvTemplate,
  enrichKpppBatchHandler,
  enrichKpppContactsHandler,
  getKpppStatus,
  getKpppTenderDetail,
  getKpppTenders,
  patchKpppConfig,
  patchKpppTenderLead,
  postKpppCsvImport,
  triggerKpppManualSync,
} from "../controllers/kppp.controller";

const router = Router();

router.use(authMiddleware, adminMiddleware);

router.get("/status", asyncHandler(getKpppStatus));
router.patch("/config", asyncHandler(patchKpppConfig));
router.post("/sync", asyncHandler(triggerKpppManualSync));
router.post("/enrich-batch", asyncHandler(enrichKpppBatchHandler));

router.get("/tenders/export", asyncHandler(downloadKpppCsv));
router.get("/tenders/csv-template", asyncHandler(downloadKpppCsvTemplate));
router.post("/tenders/import-csv", asyncHandler(postKpppCsvImport));
router.get("/tenders", asyncHandler(getKpppTenders));
router.get("/tenders/:id", asyncHandler(getKpppTenderDetail));
router.patch("/tenders/:id/lead", asyncHandler(patchKpppTenderLead));
router.post("/tenders/:id/enrich-contacts", asyncHandler(enrichKpppContactsHandler));

export default router;
