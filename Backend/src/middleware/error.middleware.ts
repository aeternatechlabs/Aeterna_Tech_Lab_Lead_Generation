import type { ErrorRequestHandler } from "express";
import { ApiError } from "../utils/ApiError";

export const errorMiddleware: ErrorRequestHandler = (
  error,
  _req,
  res,
  _next,
) => {
  const status =
    error instanceof ApiError && Number.isInteger(error.statusCode)
      ? error.statusCode
      : 500;

  const message =
    error instanceof Error ? error.message : "Unexpected server error.";

  if (status >= 500) {
    console.error(error);
  }

  res.status(status).json({
    success: false,
    message:
      process.env.NODE_ENV === "production" && status === 500
        ? "Internal server error."
        : message,
    ...(error instanceof ApiError ? { code: error.code } : {}),
  });
};
