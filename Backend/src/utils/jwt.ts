import jwt, { type JwtPayload, type SignOptions } from "jsonwebtoken";

export interface AdminTokenPayload {
  adminId: string;
  role: "admin" | "superadmin";
}

// Get JWT secret from environment variables
const getSecret = (): string => {
  const secret = process.env.JWT_SECRET;

  if (!secret || secret.length < 32) {
    throw new Error("JWT_SECRET must be set and at least 32 characters long.");
  }

  return secret;
};

// Generate admin JWT
export const signAdminToken = (payload: AdminTokenPayload): string => {
  const expiresIn = (process.env.JWT_EXPIRES_IN ||
    "1d") as SignOptions["expiresIn"];

  return jwt.sign(payload, getSecret(), { expiresIn });
};

// Verify admin JWT
export const verifyAdminToken = (token: string): AdminTokenPayload => {
  const decoded = jwt.verify(token, getSecret());

  if (
    typeof decoded !== "object" ||
    decoded === null ||
    typeof decoded.adminId !== "string" ||
    (decoded.role !== "admin" && decoded.role !== "superadmin")
  ) {
    throw new Error("Invalid admin token payload.");
  }

  return {
    adminId: decoded.adminId,
    role: decoded.role,
  };
};
