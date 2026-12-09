import express from "express";
import cors from "cors";
import cookieParser from "cookie-parser";
import mongoose from "mongoose";

import apiRoutes from "./routes";
import { errorMiddleware } from "./middleware/error.middleware";
import { getRedisHealth } from "./config/redis";

const app = express();

app.disable("x-powered-by");

// Basic HTTP security headers
app.use((_req, res, next) => {
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("X-Frame-Options", "DENY");
  res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
  next();
});

// CORS configuration
app.use(
  cors({
    origin: process.env.CLIENT_URL || "http://localhost:5173",
    credentials: true,
  }),
);

// Middleware (allow up to 8mb on /api/careers for base64 resume uploads)
app.use("/api/careers", express.json({ limit: "8mb" }));
app.use(express.json({ limit: "1mb" }));
app.use(express.urlencoded({ extended: true, limit: "1mb" }));
app.use(cookieParser());

// Root route
app.get("/", (_req, res) => {
  res.status(200).json({
    success: true,
    message: "Welcome to Aeterna Tech Labs API!",
  });
});

// Health check
app.get("/health", async (_req, res) => {
  const mongoStates: Record<number, string> = {
    0: "disconnected",
    1: "connected",
    2: "connecting",
    3: "disconnecting",
  };
  const redisHealth = await getRedisHealth();

  res.status(200).json({
    success: true,
    message: "Aeterna Tech Labs API is running.",
    services: {
      mongodb: mongoStates[mongoose.connection.readyState] || "unknown",
      redis: redisHealth.status,
      ...(redisHealth.pingMs !== undefined
        ? { redisPingMs: redisHealth.pingMs }
        : {}),
    },
  });
});

// API routes
app.use("/api", apiRoutes);

// Error handling
app.use(errorMiddleware);

export default app;
