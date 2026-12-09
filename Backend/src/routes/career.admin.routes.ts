import { Router } from "express";
import { authMiddleware } from "../middleware/auth.middleware";
import { adminMiddleware } from "../middleware/admin.middleware";
import { asyncHandler } from "../utils/asyncHandler";
import {
  createAdminCareer,
  deleteAdminCareer,
  deleteAdminCareerApplication,
  emailAdminCareerApplication,
  getAdminCareer,
  getAdminCareerApplicationResume,
  listAdminCareerApplications,
  listAdminCareers,
  updateAdminCareer,
  updateAdminCareerStatus,
} from "../controllers/career.controller";

const router = Router();

router.use(authMiddleware, adminMiddleware);

router.get("/applications", asyncHandler(listAdminCareerApplications));
router.get(
  "/applications/:applicationId/resume",
  asyncHandler(getAdminCareerApplicationResume),
);
router.post(
  "/applications/:applicationId/email",
  asyncHandler(emailAdminCareerApplication),
);
router.delete(
  "/applications/:applicationId",
  asyncHandler(deleteAdminCareerApplication),
);
router.get("/", asyncHandler(listAdminCareers));
router.post("/", asyncHandler(createAdminCareer));
router.get("/:id", asyncHandler(getAdminCareer));
router.put("/:id", asyncHandler(updateAdminCareer));
router.delete("/:id", asyncHandler(deleteAdminCareer));
router.patch("/:id/status", asyncHandler(updateAdminCareerStatus));

export default router;
