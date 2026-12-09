import { Router } from "express";
import { authMiddleware } from "../middleware/auth.middleware";
import { adminMiddleware } from "../middleware/admin.middleware";
import { asyncHandler } from "../utils/asyncHandler";
import {
  getQueueOverview,
  getSyncJobHistory,
  getWorkerHealth,
  retryFailedQueueJob,
} from "../controllers/jobs.controller";

const router = Router();

router.use(authMiddleware, adminMiddleware);

router.get("/worker-health", asyncHandler(getWorkerHealth));
router.get("/queues", asyncHandler(getQueueOverview));
router.get("/history", asyncHandler(getSyncJobHistory));
router.post("/:queueName/:jobId/retry", asyncHandler(retryFailedQueueJob));

export default router;
