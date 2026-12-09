import type { RequestHandler } from "express";
import { ApiError } from "../utils/ApiError";

export const validateLogin: RequestHandler = (req, _res, next) => {
  const { email, password } = req.body || {};
  if (
    typeof email !== "string" ||
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ||
    typeof password !== "string" ||
    password.length < 8
  ) {
    return next(
      new ApiError(
        400,
        "Provide a valid email and password (at least 8 characters).",
      ),
    );
  }
  next();
};

export const validateInvitationRegistration: RequestHandler = (
  req,
  _res,
  next,
) => {
  const { name, email, password, invitationToken } = req.body || {};
  if (
    ![name, email, password, invitationToken].every(
      (v) => typeof v === "string" && v.trim(),
    )
  ) {
    return next(
      new ApiError(
        400,
        "Name, email, password and invitation token are required.",
      ),
    );
  }
  if (password.length < 10)
    return next(
      new ApiError(400, "Password must contain at least 10 characters."),
    );
  next();
};
