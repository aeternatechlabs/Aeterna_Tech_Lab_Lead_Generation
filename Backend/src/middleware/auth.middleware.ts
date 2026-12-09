import type { RequestHandler } from "express";
import { Admin } from "../models/Admin";
import { verifyAdminToken } from "../utils/jwt";
import { ApiError } from "../utils/ApiError";

export const authMiddleware: RequestHandler = async (req, _res, next) => {
  try {
    const cookieName = process.env.COOKIE_NAME || "aeterna_admin_token";
    const token = req.cookies?.[cookieName] as string | undefined;
    if (!token)
      throw new ApiError(401, "Authentication required.", "UNAUTHENTICATED");

    const payload = verifyAdminToken(token);
    const admin = await Admin.findById(payload.adminId);
    if (!admin || !admin.isActive)
      throw new ApiError(
        401,
        "Admin account is unavailable.",
        "ADMIN_UNAVAILABLE",
      );

    req.admin = {
      id: admin.id,
      email: admin.email,
      name: admin.name,
      role: admin.role,
    };
    next();
  } catch (error) {
    next(
      error instanceof ApiError
        ? error
        : new ApiError(401, "Invalid or expired session.", "INVALID_SESSION"),
    );
  }
};
