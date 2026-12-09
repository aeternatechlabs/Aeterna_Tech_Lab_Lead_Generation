import { Router } from "express";

import {
  getAdmins,
  getAdmin,
  deactivate,
  reactivate,
  updateAdminRole,
} from "../controllers/admin.controller";

import { authMiddleware } from "../middleware/auth.middleware";
import { superAdminMiddleware } from "../middleware/admin.middleware";
import { asyncHandler } from "../utils/asyncHandler";

const router = Router();

// All routes require an authenticated superadmin
router.use(authMiddleware, superAdminMiddleware);

// Get all admins
router.get("/", asyncHandler(getAdmins));

// Get one admin
router.get("/:id", asyncHandler(getAdmin));

// Deactivate admin
router.patch("/:id/deactivate", asyncHandler(deactivate));

// Reactivate admin
router.patch("/:id/reactivate", asyncHandler(reactivate));

// Change admin role
router.patch("/:id/role", asyncHandler(updateAdminRole));

export default router;
