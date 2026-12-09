import type { Request, Response } from "express";

import {
  getAllAdmins,
  getAdminById,
  deactivateAdmin,
  reactivateAdmin,
  changeAdminRole,
} from "../services/admin.service";

import { ApiError } from "../utils/ApiError";
import { AdminInvitation } from "../models/AdminInvitation";

// Safely get the admin ID from Express route parameters
function getRouteAdminId(req: Request): string {
  const adminId = req.params.id;

  if (typeof adminId !== "string") {
    throw new ApiError(400, "Invalid admin ID.", "INVALID_ADMIN_ID");
  }

  return adminId;
}

// Get all admins
export const getAdmins = async (_req: Request, res: Response) => {
  const admins = await getAllAdmins();

  res.status(200).json({
    success: true,
    count: admins.length,
    data: { admins },
  });
};

// Get admin by ID
export const getAdmin = async (req: Request, res: Response) => {
  const admin = await getAdminById(getRouteAdminId(req));

  res.status(200).json({
    success: true,
    data: { admin },
  });
};

// Deactivate admin
export const deactivate = async (req: Request, res: Response) => {
  const targetAdminId = getRouteAdminId(req);

  // Prevent superadmin from deactivating their own account
  if (req.admin?.id.toLowerCase() === targetAdminId.toLowerCase()) {
    throw new ApiError(
      400,
      "You cannot deactivate your own account.",
      "SELF_DEACTIVATION_NOT_ALLOWED",
    );
  }

  const admin = await deactivateAdmin(targetAdminId);
  if (admin?.email) {
    await AdminInvitation.deleteMany({ email: admin.email.toLowerCase() });
  }

  res.status(200).json({
    success: true,
    message: "Admin account deactivated successfully.",
    data: { admin },
  });
};

// Reactivate admin
export const reactivate = async (req: Request, res: Response) => {
  const admin = await reactivateAdmin(getRouteAdminId(req));

  res.status(200).json({
    success: true,
    message: "Admin account reactivated successfully.",
    data: { admin },
  });
};

// Change admin role
export const updateAdminRole = async (req: Request, res: Response) => {
  const targetAdminId = getRouteAdminId(req);

  const { role } = req.body as {
    role: "admin" | "superadmin";
  };

  // Prevent superadmin from demoting their own account
  if (
    req.admin?.id.toLowerCase() === targetAdminId.toLowerCase() &&
    role === "admin"
  ) {
    throw new ApiError(
      400,
      "You cannot demote your own superadmin account.",
      "SELF_DEMOTION_NOT_ALLOWED",
    );
  }

  const admin = await changeAdminRole(targetAdminId, role);

  res.status(200).json({
    success: true,
    message: "Admin role updated successfully.",
    data: { admin },
  });
};
