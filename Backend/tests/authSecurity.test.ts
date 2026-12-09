import { describe, expect, it, vi } from "vitest";
import type { Request, Response, NextFunction } from "express";
import { signAdminToken, verifyAdminToken } from "../src/utils/jwt";
import { authMiddleware } from "../src/middleware/auth.middleware";
import {
  adminMiddleware,
  superAdminMiddleware,
} from "../src/middleware/admin.middleware";
import { ApiError } from "../src/utils/ApiError";

describe("admin JWT and middleware security", () => {
  it("signs and verifies valid admin JWT tokens", () => {
    process.env.JWT_SECRET =
      "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef";
    const token = signAdminToken({ adminId: "admin-123", role: "superadmin" });
    const decoded = verifyAdminToken(token);
    expect(decoded).toEqual({ adminId: "admin-123", role: "superadmin" });
  });

  it("rejects unauthenticated requests in authMiddleware with 401 ApiError", async () => {
    const req = { cookies: {} } as unknown as Request;
    const res = {} as Response;
    const next = vi.fn() as unknown as NextFunction;

    await authMiddleware(req, res, next);
    const err = (next as unknown as ReturnType<typeof vi.fn>).mock.calls[0][0];
    expect(err).toBeInstanceOf(ApiError);
    expect(err.statusCode).toBe(401);
  });

  it("enforces admin and superadmin roles in middleware", () => {
    const nextAdmin = vi.fn() as unknown as NextFunction;
    adminMiddleware(
      { admin: { id: "1", email: "a@b.com", name: "A", role: "admin" } } as Request,
      {} as Response,
      nextAdmin,
    );
    expect((nextAdmin as unknown as ReturnType<typeof vi.fn>).mock.calls[0][0]).toBeUndefined();

    const nextSuper = vi.fn() as unknown as NextFunction;
    superAdminMiddleware(
      { admin: { id: "1", email: "a@b.com", name: "A", role: "admin" } } as Request,
      {} as Response,
      nextSuper,
    );
    const err = (nextSuper as unknown as ReturnType<typeof vi.fn>).mock.calls[0][0];
    expect(err).toBeInstanceOf(ApiError);
    expect(err.statusCode).toBe(403);
  });
});
