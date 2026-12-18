import { Router } from "express";
import { authMiddleware } from "../middleware/auth.middleware";
import { adminMiddleware } from "../middleware/admin.middleware";
import { asyncHandler } from "../utils/asyncHandler";
import {
  addLeadActivity,
  discoverSearchResults,
  listSearchCandidates,
  reviewSearchCandidate,
  importApprovedSearchCandidate,
  getAnalyticsOverview,
  getAutomationStatus,
  getDashboardSummary,
  getLeadDetail,
  getStatesCoverageReport,
  exportBusinessesReadyContactsCsv,
  exportCollegesReadyContactsCsv,
  exportCompaniesReadyContactsCsv,
  listBusinesses,
  listColleges,
  listCompanies,
  triggerAutomationTick,
  triggerBatchEnrichment,
  triggerEmailEnrichment,
  triggerEntityEnrichment,
  updateAutomationSettings,
  updateLeadCrmState,
} from "../controllers/intelligence.controller";

const router = Router();

router.use(authMiddleware, adminMiddleware);

router.get("/dashboard", asyncHandler(getDashboardSummary));
router.post("/search/discover", asyncHandler(discoverSearchResults));
router.get("/search/candidates", asyncHandler(listSearchCandidates));
router.patch("/search/candidates/:id/review", asyncHandler(reviewSearchCandidate));
router.post("/search/candidates/:id/import", asyncHandler(importApprovedSearchCandidate));
router.get("/analytics", asyncHandler(getAnalyticsOverview));
router.get("/automation/status", asyncHandler(getAutomationStatus));
router.patch("/automation/config", asyncHandler(updateAutomationSettings));
router.post("/automation/tick", asyncHandler(triggerAutomationTick));
router.get("/states-coverage", asyncHandler(getStatesCoverageReport));
router.get("/companies", asyncHandler(listCompanies));
router.get("/companies/export-csv", asyncHandler(exportCompaniesReadyContactsCsv));
router.get("/businesses", asyncHandler(listBusinesses));
router.get("/businesses/export-csv", asyncHandler(exportBusinessesReadyContactsCsv));
router.get("/colleges", asyncHandler(listColleges));
router.get("/colleges/export-csv", asyncHandler(exportCollegesReadyContactsCsv));
router.get("/leads/:entityType/:id", asyncHandler(getLeadDetail));
router.patch("/leads/:entityType/:id", asyncHandler(updateLeadCrmState));
router.post("/leads/:entityType/:id/activities", asyncHandler(addLeadActivity));
router.post("/leads/:entityType/:id/enrich", asyncHandler(triggerEntityEnrichment));
router.post("/leads/:entityType/:id/enrich-email", asyncHandler(triggerEmailEnrichment));
router.post("/enrich-batch", asyncHandler(triggerBatchEnrichment));

export default router;
