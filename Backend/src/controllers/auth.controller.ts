import type { Request, Response } from "express";

import {
  createInvitation,
  loginAdmin,
  registerInvitedAdmin,
} from "../services/auth.service";

import { signAdminToken } from "../utils/jwt";
import { ApiError } from "../utils/ApiError";
import {
  buildProfessionalEmailHtml,
  isResendConfigured,
  sendEmailWithResend,
} from "../integrations/resend.client";
import { Admin } from "../models/Admin";
import { comparePassword, hashPassword } from "../utils/password";

const cookieOptions = () => ({
  httpOnly: true,
  secure: process.env.COOKIE_SECURE === "true",
  sameSite: "lax" as const,
  path: "/",
  maxAge: 24 * 60 * 60 * 1000,
});

// Admin login
export const login = async (req: Request, res: Response) => {
  const { email, password } = req.body as {
    email: string;
    password: string;
  };

  const admin = await loginAdmin(email, password);
  const token = signAdminToken({
    adminId: admin.id,
    role: admin.role,
  });

  res.cookie(
    process.env.COOKIE_NAME || "aeterna_admin_token",
    token,
    cookieOptions(),
  );

  res.json({
    success: true,
    message: "Login successful.",
    data: { admin },
  });
};

// Admin logout
export const logout = (_req: Request, res: Response) => {
  res.clearCookie(process.env.COOKIE_NAME || "aeterna_admin_token", {
    httpOnly: true,
    secure: process.env.COOKIE_SECURE === "true",
    sameSite: "lax",
    path: "/",
  });

  res.json({
    success: true,
    message: "Logged out.",
  });
};

// Get logged-in admin
export const me = async (req: Request, res: Response) => {
  res.json({
    success: true,
    data: { admin: req.admin },
  });
};

// Create admin invitation
export const invite = async (req: Request, res: Response) => {
  const { email, role } = req.body as { email: string; role?: string };

  if (!req.admin) {
    throw new ApiError(401, "Authentication required.");
  }

  const invitation = await createInvitation(email, req.admin.id, role);
  const registerUrl = `${process.env.FRONTEND_URL || "http://localhost:5173"}/admin/register`;

  let emailSent = false;
  let emailError: string | undefined;
  if (isResendConfigured()) {
    const subject = `Invitation to Aeterna Tech Labs Admin CRM (${invitation.roleLabel})`;
    const text = `Hello,\n\nYou have been invited to join the Aeterna Tech Labs Admin CRM as ${invitation.roleLabel}.\n\n1. Open: ${registerUrl}\n2. Enter your email: ${email.toLowerCase().trim()}\n3. Use this one-time invitation token:\n${invitation.invitationToken}\n\nThis invitation expires on ${new Date(invitation.expiresAt).toUTCString()}.`;
    const html = buildProfessionalEmailHtml({
      subject,
      body: text,
      organisationName: "Admin Team Invitation",
    });
    const sendRes = await sendEmailWithResend({
      to: email.toLowerCase().trim(),
      subject,
      text,
      html,
    });
    emailSent = sendRes.success;
    if (!sendRes.success) {
      emailError = sendRes.error || "Resend delivery failed.";
      console.error("[auth.invite] Resend delivery failed:", emailError);
    }
  } else {
    emailError = "RESEND_API_KEY is not configured in Backend/.env.";
  }

  res.status(201).json({
    success: true,
    message: emailSent
      ? `Invitation created and emailed to ${email.toLowerCase().trim()}.`
      : `Invitation created, but email failed: ${emailError || "Share the one-time token manually."}`,
    data: { ...invitation, emailSent, emailError },
  });
};

// Register admin using invitation
export const register = async (req: Request, res: Response) => {
  const admin = await registerInvitedAdmin(req.body);

  res.status(201).json({
    success: true,
    message: "Admin registered.",
    data: { admin },
  });
};

// Update logged-in admin profile
export const updateProfile = async (req: Request, res: Response) => {
  if (!req.admin) {
    throw new ApiError(401, "Authentication required.");
  }
  const { name, email } = (req.body || {}) as { name?: string; email?: string };
  if (!name?.trim() || !email?.trim()) {
    throw new ApiError(400, "Name and email are required.", "INVALID_PROFILE");
  }
  const cleanEmail = email.trim().toLowerCase();
  const conflict = await Admin.findOne({
    email: cleanEmail,
    _id: { $ne: req.admin.id },
  })
    .select("_id")
    .lean();
  if (conflict) {
    throw new ApiError(409, "Email already in use by another admin.", "EMAIL_CONFLICT");
  }

  const updated = await Admin.findByIdAndUpdate(
    req.admin.id,
    { $set: { name: name.trim(), email: cleanEmail } },
    { new: true, projection: { passwordHash: 0 } },
  ).lean();

  res.status(200).json({
    success: true,
    message: "Profile updated.",
    data: {
      admin: updated
        ? {
            id: String(updated._id),
            name: updated.name,
            email: updated.email,
            role: updated.role,
          }
        : req.admin,
    },
  });
};

// Change logged-in admin password
export const changePassword = async (req: Request, res: Response) => {
  if (!req.admin) {
    throw new ApiError(401, "Authentication required.");
  }
  const { currentPassword, newPassword } = (req.body || {}) as {
    currentPassword?: string;
    newPassword?: string;
  };
  if (!currentPassword || !newPassword || newPassword.length < 8) {
    throw new ApiError(
      400,
      "Current password and a new password of at least 8 characters are required.",
      "INVALID_PASSWORD",
    );
  }
  const admin = await Admin.findById(req.admin.id);
  if (!admin) {
    throw new ApiError(404, "Admin account not found.", "NOT_FOUND");
  }
  const valid = await comparePassword(currentPassword, admin.passwordHash);
  if (!valid) {
    throw new ApiError(400, "Current password is incorrect.", "INVALID_CURRENT_PASSWORD");
  }
  admin.passwordHash = await hashPassword(newPassword);
  await admin.save();

  res.status(200).json({
    success: true,
    message: "Password updated successfully.",
  });
};
