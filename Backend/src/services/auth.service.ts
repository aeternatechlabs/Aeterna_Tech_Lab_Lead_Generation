import crypto from "node:crypto";
import { Admin } from "../models/Admin";
import { AdminInvitation } from "../models/AdminInvitation";
import { ApiError } from "../utils/ApiError";
import { comparePassword, hashPassword } from "../utils/password";

// Admin login
export async function loginAdmin(email: string, password: string) {
  const admin = await Admin.findOne({
    email: email.toLowerCase().trim(),
    isActive: true,
  }).select("+passwordHash");

  if (!admin || !(await comparePassword(password, admin.passwordHash))) {
    throw new ApiError(
      401,
      "Invalid email or password.",
      "INVALID_CREDENTIALS",
    );
  }

  admin.lastLoginAt = new Date();
  await admin.save();

  return {
    id: admin.id,
    name: admin.name,
    email: admin.email,
    role: admin.role,
  };
}

// Create admin invitation
export async function createInvitation(
  email: string,
  createdBy: string,
  roleInput?: string,
) {
  const normalizedEmail = email.toLowerCase().trim();

  if (await Admin.exists({ email: normalizedEmail })) {
    throw new ApiError(
      409,
      "An admin with this email already exists.",
      "ADMIN_EXISTS",
    );
  }

  const rawToken = crypto.randomBytes(32).toString("hex");

  const tokenHash = crypto.createHash("sha256").update(rawToken).digest("hex");

  // Invitation expires after 24 hours
  const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000);
  const roleLabel = roleInput?.trim() || "Research Lead";
  const dbRole =
    roleLabel === "Principal Admin" || roleLabel === "superadmin"
      ? "superadmin"
      : "admin";

  const created = await AdminInvitation.create({
    email: normalizedEmail,
    tokenHash,
    role: dbRole,
    roleLabel,
    expiresAt,
    createdBy,
  });

  return {
    id: String(created._id),
    invitationToken: rawToken,
    expiresAt,
    role: dbRole,
    roleLabel,
  };
}

// Register admin using invitation
export async function registerInvitedAdmin(input: {
  name: string;
  email: string;
  password: string;
  invitationToken: string;
}) {
  const normalizedEmail = input.email.toLowerCase().trim();

  const tokenHash = crypto
    .createHash("sha256")
    .update(input.invitationToken.trim())
    .digest("hex");

  const invitation = await AdminInvitation.findOne({
    email: normalizedEmail,
    tokenHash,
    usedAt: null,
    expiresAt: { $gt: new Date() },
  }).select("+tokenHash");

  if (!invitation) {
    throw new ApiError(
      400,
      "Invitation is invalid, expired or already used.",
      "INVALID_INVITATION",
    );
  }

  if (await Admin.exists({ email: normalizedEmail })) {
    throw new ApiError(409, "Admin account already exists.", "ADMIN_EXISTS");
  }

  const admin = await Admin.create({
    name: input.name.trim(),
    email: normalizedEmail,
    passwordHash: await hashPassword(input.password),
    role: invitation.role || "admin",
  });

  invitation.usedAt = new Date();
  await invitation.save();

  return {
    id: admin.id,
    name: admin.name,
    email: admin.email,
    role: admin.role,
  };
}
