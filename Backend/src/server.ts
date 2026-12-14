import dotenv from "dotenv";
dotenv.config();

import app from "./app";
import { connectDB } from "./config/db";
import { connectRedis, disconnectRedis } from "./config/redis";
import { getWorkerHealthStatus } from "./services/workerHealth.service";
import { startWorkers } from "./workers";

const PORT = Number(process.env.PORT || 3000);

async function startServer() {
  try {
    await connectDB();
    const redisReady = await connectRedis();

    let embeddedWorker: { stop: () => Promise<void> } | null = null;
    if (redisReady && process.env.DISABLE_EMBEDDED_WORKER !== "true") {
      try {
        const health = await getWorkerHealthStatus();
        if (!health.online) {
          embeddedWorker = await startWorkers({ embedded: true });
        }
      } catch (workerErr) {
        console.warn(
          "[server] Embedded worker startup skipped:",
          workerErr instanceof Error ? workerErr.message : workerErr,
        );
      }
    }

    const server = app.listen(PORT, () => {
      console.log(`Aeterna API listening on port ${PORT}`);
    });

    const shutdown = async (signal: string) => {
      console.log(`Received ${signal}. Closing server and Redis...`);
      if (embeddedWorker) {
        await embeddedWorker.stop().catch(() => undefined);
      }
      await disconnectRedis();
      server.close(() => {
        process.exit(0);
      });
    };

    process.on("SIGINT", () => void shutdown("SIGINT"));
    process.on("SIGTERM", () => void shutdown("SIGTERM"));
  } catch (error) {
    console.error("Failed to start server:", error);
    process.exit(1);
  }
}

void startServer();
