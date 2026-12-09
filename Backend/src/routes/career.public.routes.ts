import { Router } from "express";
import { asyncHandler } from "../utils/asyncHandler";
import { publicFormRateLimiter } from "../middleware/rateLimit.middleware";
import {
  applyToCareer,
  getPublicCareer,
  listPublicCareers,
} from "../controllers/career.controller";

const router = Router();

router.get("/", asyncHandler(listPublicCareers));
router.get("/:id", asyncHandler(getPublicCareer));
router.post("/:id/apply", publicFormRateLimiter, asyncHandler(applyToCareer));

export default router;
