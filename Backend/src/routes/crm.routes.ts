import { Router } from "express";
import { authMiddleware } from "../middleware/auth.middleware";
import { adminMiddleware } from "../middleware/admin.middleware";
import { publicFormRateLimiter } from "../middleware/rateLimit.middleware";
import { asyncHandler } from "../utils/asyncHandler";
import {
  createCallLog,
  createEmailLog,
  createMeeting,
  createPublicEnquiry,
  createPublicMeetingRequest,
  deleteEmailLog,
  getCalcomIntegrationStatus,
  getCalcomSlots,
  getCrmSnapshot,
  getWorkspaceSettings,
  handleCalcomWebhook,
  retryEmailLog,
  reviewMeetingRequest,
  revokeAdminInvitation,
  syncCalcomMeetings,
  syncSingleMeetingToCalcom,
  updateCallLog,
  updateMeeting,
  updatePublicEnquiryStatus,
  updateWorkspaceSettings,
} from "../controllers/crm.controller";

const router = Router();

// Public website submission endpoints
router.post("/public/enquiries", publicFormRateLimiter, asyncHandler(createPublicEnquiry));
router.post("/public/meeting-requests", publicFormRateLimiter, asyncHandler(createPublicMeetingRequest));
router.get("/public/calcom/slots", publicFormRateLimiter, asyncHandler(getCalcomSlots));
router.post("/public/calcom/webhook", asyncHandler(handleCalcomWebhook));

// Protected CRM admin endpoints
router.use(authMiddleware, adminMiddleware);
router.get("/snapshot", asyncHandler(getCrmSnapshot));
router.get("/calcom/status", asyncHandler(getCalcomIntegrationStatus));
router.get("/calcom/slots", asyncHandler(getCalcomSlots));
router.post("/calcom/sync", asyncHandler(syncCalcomMeetings));
router.post("/meetings/:id/sync-calcom", asyncHandler(syncSingleMeetingToCalcom));
router.patch("/enquiries/:id/status", asyncHandler(updatePublicEnquiryStatus));
router.patch("/meeting-requests/:id/review", asyncHandler(reviewMeetingRequest));
router.post("/meetings", asyncHandler(createMeeting));
router.patch("/meetings/:id", asyncHandler(updateMeeting));
router.post("/calls", asyncHandler(createCallLog));
router.patch("/calls/:id", asyncHandler(updateCallLog));
router.post("/emails", asyncHandler(createEmailLog));
router.patch("/emails/:id/retry", asyncHandler(retryEmailLog));
router.delete("/emails/:id", asyncHandler(deleteEmailLog));
router.get("/settings", asyncHandler(getWorkspaceSettings));
router.patch("/settings", asyncHandler(updateWorkspaceSettings));
router.delete("/settings/invitations/:id", asyncHandler(revokeAdminInvitation));

export default router;
