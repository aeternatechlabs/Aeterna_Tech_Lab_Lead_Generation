import type { Request, Response } from "express";
import { SyncJob } from "../models/SyncJob";
import { AuditLog } from "../models/AuditLog";
import { ApiError } from "../utils/ApiError";
import { getAllIntelligenceQueues } from "../queues/ingestionQueues";
import { getWorkerHealthStatus } from "../services/workerHealth.service";

export const getWorkerHealth = async (_req: Request, res: Response) => {
  const health = await getWorkerHealthStatus();
  res.status(200).json({
    success: true,
    data: { worker: health },
  });
};

export const getQueueOverview = async (_req: Request, res: Response) => {
  const queues = getAllIntelligenceQueues();
  const summaries = await Promise.all(
    queues.map(async (q) => {
      try {
        const counts = await q.getJobCounts(
          "waiting",
          "active",
          "completed",
          "failed",
          "delayed",
        );
        const failedJobs = await q.getFailed(0, 10);
        return {
          name: q.name,
          counts,
          failedSamples: failedJobs.map((j) => ({
            id: String(j.id ?? ""),
            name: j.name,
            failedReason: j.failedReason,
            attemptsMade: j.attemptsMade,
            timestamp: j.timestamp,
          })),
        };
      } catch (err) {
        return {
          name: q.name,
          counts: { waiting: 0, active: 0, completed: 0, failed: 0, delayed: 0 },
          failedSamples: [],
          error: err instanceof Error ? err.message : "Redis unavailable",
        };
      }
    }),
  );

  res.status(200).json({
    success: true,
    data: { queues: summaries },
  });
};

export const getSyncJobHistory = async (req: Request, res: Response) => {
  const page = Math.max(1, Number(req.query.page || 1));
  const pageSize = Math.min(50, Math.max(1, Number(req.query.pageSize || 20)));
  const sourceCode =
    typeof req.query.sourceCode === "string"
      ? req.query.sourceCode.trim()
      : undefined;

  const filter = sourceCode ? { sourceCode } : {};
  const [jobs, total] = await Promise.all([
    SyncJob.find(filter)
      .sort({ startedAt: -1 })
      .skip((page - 1) * pageSize)
      .limit(pageSize)
      .lean(),
    SyncJob.countDocuments(filter),
  ]);

  res.status(200).json({
    success: true,
    data: {
      jobs,
      pagination: { page, pageSize, total },
    },
  });
};

export const retryFailedQueueJob = async (req: Request, res: Response) => {
  const queueName = String(req.params.queueName || "").trim();
  const jobId = String(req.params.jobId || "").trim();

  const queue = getAllIntelligenceQueues().find((q) => q.name === queueName);
  if (!queue) {
    throw new ApiError(404, `Queue "${queueName}" not found.`, "QUEUE_NOT_FOUND");
  }

  const job = await queue.getJob(jobId);
  if (!job) {
    throw new ApiError(
      404,
      `Job "${jobId}" not found in "${queueName}".`,
      "JOB_NOT_FOUND",
    );
  }

  await job.retry();

  await AuditLog.create({
    actorId: req.admin?.id,
    action: "QUEUE_JOB_RETRIED",
    targetType: "queue_job",
    targetId: `${queueName}:${jobId}`,
    ipAddress: req.ip,
  });

  res.status(200).json({
    success: true,
    message: `Job ${jobId} in ${queueName} queued for retry.`,
  });
};
