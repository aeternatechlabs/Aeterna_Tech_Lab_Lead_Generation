import { Admin } from "../models/Admin";
import { ApiError } from "../utils/ApiError";
import { withAdminLock } from "./systemLock.service";

// List all admins
export async function getAllAdmins() {
  const admins = await Admin.find()
    .select("-passwordHash -__v")
    .sort({ createdAt: -1 })
    .lean();

  return admins;
}

// Get one admin by ID
export async function getAdminById(adminId: string) {
  if (!/^[0-9a-fA-F]{24}$/.test(adminId)) {
    throw new ApiError(400, "Invalid admin ID.", "INVALID_ADMIN_ID");
  }

  const admin = await Admin.findById(adminId)
    .select("-passwordHash -__v")
    .lean();

  if (!admin) {
    throw new ApiError(404, "Admin not found.", "ADMIN_NOT_FOUND");
  }

  return admin;
}

// Deactivate an admin account
export async function deactivateAdmin(adminId: string) {
  return withAdminLock(async (assertLockOwned) => {
    if (!/^[0-9a-fA-F]{24}$/.test(adminId)) {
      throw new ApiError(400, "Invalid admin ID.", "INVALID_ADMIN_ID");
    }

    const admin = await Admin.findById(adminId);

    if (!admin) {
      throw new ApiError(404, "Admin not found.", "ADMIN_NOT_FOUND");
    }

    if (!admin.isActive) {
      throw new ApiError(
        400,
        "This admin account is already inactive.",
        "ADMIN_ALREADY_INACTIVE",
      );
    }

    // Protect the last active superadmin
    if (admin.role === "superadmin") {
      const activeSuperadmins = await Admin.countDocuments({
        role: "superadmin",
        isActive: true,
      });

      if (activeSuperadmins <= 1) {
        throw new ApiError(
          400,
          "Cannot deactivate the last active superadmin.",
          "LAST_SUPERADMIN",
        );
      }
    }

    // Confirm this request still owns the lock before updating
    assertLockOwned();

    admin.isActive = false;
    await admin.save();

    return {
      id: admin.id,
      name: admin.name,
      email: admin.email,
      role: admin.role,
      isActive: admin.isActive,
    };
  });
}

// Reactivate an admin account
export async function reactivateAdmin(adminId: string) {
  if (!/^[0-9a-fA-F]{24}$/.test(adminId)) {
    throw new ApiError(400, "Invalid admin ID.", "INVALID_ADMIN_ID");
  }

  const admin = await Admin.findById(adminId);

  if (!admin) {
    throw new ApiError(404, "Admin not found.", "ADMIN_NOT_FOUND");
  }

  if (admin.isActive) {
    throw new ApiError(
      400,
      "This admin account is already active.",
      "ADMIN_ALREADY_ACTIVE",
    );
  }

  admin.isActive = true;
  await admin.save();

  return {
    id: admin.id,
    name: admin.name,
    email: admin.email,
    role: admin.role,
    isActive: admin.isActive,
  };
}

type AdminRole = "admin" | "superadmin";

// Change an admin's role
export async function changeAdminRole(adminId: string, newRole: AdminRole) {
  return withAdminLock(async (assertLockOwned) => {
    if (!/^[0-9a-fA-F]{24}$/.test(adminId)) {
      throw new ApiError(400, "Invalid admin ID.", "INVALID_ADMIN_ID");
    }

    if (!["admin", "superadmin"].includes(newRole)) {
      throw new ApiError(400, "Invalid admin role.", "INVALID_ADMIN_ROLE");
    }

    const admin = await Admin.findById(adminId);

    if (!admin) {
      throw new ApiError(404, "Admin not found.", "ADMIN_NOT_FOUND");
    }

    if (admin.role === newRole) {
      throw new ApiError(
        400,
        `This admin already has the ${newRole} role.`,
        "ROLE_UNCHANGED",
      );
    }

    // Prevent demoting the last active superadmin
    if (admin.role === "superadmin" && newRole === "admin" && admin.isActive) {
      const activeSuperadmins = await Admin.countDocuments({
        role: "superadmin",
        isActive: true,
      });

      if (activeSuperadmins <= 1) {
        throw new ApiError(
          400,
          "Cannot demote the last active superadmin.",
          "LAST_SUPERADMIN",
        );
      }
    }

    // Confirm this request still owns the lock before updating
    assertLockOwned();

    admin.role = newRole;
    await admin.save();

    return {
      id: admin.id,
      name: admin.name,
      email: admin.email,
      role: admin.role,
      isActive: admin.isActive,
    };
  });
}
