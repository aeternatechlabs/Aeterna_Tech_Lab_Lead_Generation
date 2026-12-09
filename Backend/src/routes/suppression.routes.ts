import { Router } from "express";
import { authMiddleware } from "../middleware/auth.middleware";
import { adminMiddleware } from "../middleware/admin.middleware";
import { asyncHandler } from "../utils/asyncHandler";
import {
  addSuppressionEntry,
  listSuppressionEntries,
  removeSuppressionEntry,
} from "../controllers/suppression.controller";

const router = Router();

router.use(authMiddleware, adminMiddleware);

router.get("/", asyncHandler(listSuppressionEntries));
router.post("/", asyncHandler(addSuppressionEntry));
router.delete("/:id", asyncHandler(removeSuppressionEntry));

export default router;
