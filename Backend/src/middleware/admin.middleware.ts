import type { RequestHandler } from "express";
import { ApiError } from "../utils/ApiError";

export const adminMiddleware: RequestHandler = (req, _res, next) => {
  if (!req.admin || !["admin", "superadmin"].includes(req.admin.role)) {
    return next(
      new ApiError(403, "Administrator permission required.", "FORBIDDEN"),
    );
  }
  next();
};

export const superAdminMiddleware: RequestHandler = (req, _res, next) => {
  if (req.admin?.role !== "superadmin")
    return next(
      new ApiError(403, "Super-admin permission required.", "FORBIDDEN"),
    );
  next();
};
