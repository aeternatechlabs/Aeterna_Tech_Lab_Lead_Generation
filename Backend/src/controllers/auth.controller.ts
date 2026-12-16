import crypto from "crypto";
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

const RESET_TOKEN_TTL_MS = 15 * 60 * 1000;

function hashResetToken(rawToken: string): string {
  return crypto.createHash("sha256").update(rawToken).digest("hex");
}

// Request password reset link via Resend
export const forgotPassword = async (req: Request, res: Response) => {
  const { email } = (req.body || {}) as { email?: string };
  const cleanEmail = String(email || "").trim().toLowerCase();

  if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
    throw new ApiError(
      400,
      "Please enter a valid administrator email address.",
      "INVALID_EMAIL",
    );
  }

  if (!isResendConfigured()) {
    throw new ApiError(
      503,
      "Email service is not configured (RESEND_API_KEY missing).",
      "EMAIL_NOT_CONFIGURED",
    );
  }

  const genericMessage =
    "If an active administrator account exists for that email, a password reset link has been sent.";

  const admin = await Admin.findOne({ email: cleanEmail, isActive: true });
  if (!admin) {
    res.status(200).json({ success: true, message: genericMessage });
    return;
  }

  const rawToken = crypto.randomBytes(32).toString("hex");
  admin.resetPasswordTokenHash = hashResetToken(rawToken);
  admin.resetPasswordExpiresAt = new Date(Date.now() + RESET_TOKEN_TTL_MS);
  await admin.save();

  const frontendBase = String(
    process.env.FRONTEND_URL || "http://localhost:5173",
  ).replace(/\/$/, "");
  const resetUrl = `${frontendBase}/admin/reset-password?token=${encodeURIComponent(rawToken)}&email=${encodeURIComponent(cleanEmail)}`;

  const subject = "Reset your Aeterna Tech Labs Admin password";
  const text = `Hello ${admin.name || "Administrator"},\n\nWe received a request to reset your Aeterna Tech Labs Admin Dashboard password.\n\nClick or open this link to set a new password (valid for 15 minutes):\n${resetUrl}\n\nIf you did not request this reset, you can safely ignore this email.`;
  const html = buildProfessionalEmailHtml({
    subject,
    body: text,
    contactName: admin.name,
    organisationName: "Admin Security",
    includeBanner: false,
  });

  const sendRes = await sendEmailWithResend({
    to: cleanEmail,
    subject,
    text,
    html,
  });

  if (!sendRes.success) {
    admin.resetPasswordTokenHash = undefined;
    admin.resetPasswordExpiresAt = undefined;
    await admin.save();
    console.error("[auth.forgotPassword] Resend delivery failed:", sendRes.error);
    throw new ApiError(
      502,
      sendRes.error || "Failed to send password reset email.",
      "EMAIL_SEND_FAILED",
    );
  }

  res.status(200).json({ success: true, message: genericMessage });
};

// Complete password reset using one-time token
export const resetPassword = async (req: Request, res: Response) => {
  const { email, token, newPassword } = (req.body || {}) as {
    email?: string;
    token?: string;
    newPassword?: string;
  };

  const cleanEmail = String(email || "").trim().toLowerCase();
  const rawToken = String(token || "").trim();

  if (!cleanEmail || !rawToken) {
    throw new ApiError(
      400,
      "Reset link is invalid or incomplete.",
      "INVALID_RESET_TOKEN",
    );
  }

  if (!newPassword || newPassword.length < 8) {
    throw new ApiError(
      400,
      "New password must be at least 8 characters long.",
      "INVALID_PASSWORD",
    );
  }

  const admin = await Admin.findOne({ email: cleanEmail, isActive: true }).select(
    "+resetPasswordTokenHash +resetPasswordExpiresAt",
  );

  if (
    !admin ||
    !admin.resetPasswordTokenHash ||
    !admin.resetPasswordExpiresAt ||
    admin.resetPasswordExpiresAt.getTime() < Date.now()
  ) {
    throw new ApiError(
      400,
      "This password reset link is invalid or has expired.",
      "INVALID_RESET_TOKEN",
    );
  }

  const expectedBuf = Buffer.from(admin.resetPasswordTokenHash, "hex");
  const actualBuf = Buffer.from(hashResetToken(rawToken), "hex");
  const matches =
    expectedBuf.length === actualBuf.length &&
    crypto.timingSafeEqual(expectedBuf, actualBuf);

  if (!matches) {
    throw new ApiError(
      400,
      "This password reset link is invalid or has expired.",
      "INVALID_RESET_TOKEN",
    );
  }

  admin.passwordHash = await hashPassword(newPassword);
  admin.resetPasswordTokenHash = undefined;
  admin.resetPasswordExpiresAt = undefined;
  await admin.save();

  res.status(200).json({
    success: true,
    message: "Your password has been reset. You can now sign in.",
  });
};
