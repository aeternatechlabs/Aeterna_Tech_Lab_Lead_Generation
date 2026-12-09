import { Router } from "express";

import {
  changePassword,
  invite,
  login,
  logout,
  me,
  register,
  updateProfile,
} from "../controllers/auth.controller";

import { asyncHandler } from "../utils/asyncHandler";
import { authMiddleware } from "../middleware/auth.middleware";
import { superAdminMiddleware } from "../middleware/admin.middleware";
import { authRateLimiter } from "../middleware/rateLimit.middleware";

import {
  validateLogin,
  validateInvitationRegistration,
} from "../validators/auth.validator";

const router = Router();

// Admin login
router.post("/login", authRateLimiter, validateLogin, asyncHandler(login));

// Admin logout
router.post("/logout", logout);

// Get logged-in admin
router.get("/me", authMiddleware, asyncHandler(me));

// Update profile & password for logged-in admin
router.patch("/profile", authMiddleware, asyncHandler(updateProfile));
router.patch("/password", authMiddleware, asyncHandler(changePassword));

// Create admin invitation - superadmin only
router.post(
  "/invitations",
  authMiddleware,
  superAdminMiddleware,
  asyncHandler(invite),
);

// Register through invitation
router.post(
  "/register",
  authRateLimiter,
  validateInvitationRegistration,
  asyncHandler(register),
);

export default router;
