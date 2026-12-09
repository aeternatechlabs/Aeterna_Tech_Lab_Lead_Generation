import { Queue } from "bullmq";
import { INDIA_STATE_CONFIGS } from "../constants/sources.constants";
import { getBullMqConnection } from "./bullmqConnection";
import { QUEUE_NAMES } from "./queueNames";

export interface CompanySyncJobPayload {
  sourceCode: "data_gov_mca";
  triggerType: "scheduled" | "manual";
  triggeredBy?: string;
  stateCode?: string;
  limit?: number;
  maxPages?: number;
  startOffset?: number;
}

export const companySyncQueue = new Queue<CompanySyncJobPayload>(
  QUEUE_NAMES.COMPANY_SYNC,
  {
    connection: getBullMqConnection(),
    defaultJobOptions: {
      attempts: 3,
      backoff: {
        type: "exponential",
        delay: 3000,
      },
      removeOnComplete: { count: 200 },
      removeOnFail: { count: 500 },
    },
  },
);

export async function enqueueCompanySyncJob(
  payload: CompanySyncJobPayload,
  jobIdOverride?: string,
) {
  return companySyncQueue.add("sync-data-gov-mca", payload, {
    ...(jobIdOverride ? { jobId: jobIdOverride } : {}),
  });
}

export async function enqueueAllIndiaCompanySync(params: {
  triggerType: "scheduled" | "manual";
  triggeredBy?: string;
  limitPerState?: number;
  maxPagesPerState?: number;
}): Promise<{ queuedStates: number; firstJobId: string }> {
  const limit = params.limitPerState ?? 50;
  const maxPages = params.maxPagesPerState ?? 1;
  const enabledStates = INDIA_STATE_CONFIGS.filter((s) => s.enabled);

  const jobs = await companySyncQueue.addBulk(
    enabledStates.map((st) => ({
      name: `sync-data-gov-${st.code.toLowerCase()}`,
      data: {
        sourceCode: "data_gov_mca" as const,
        triggerType: params.triggerType,
        triggeredBy: params.triggeredBy,
        stateCode: st.apiFilterValue,
        limit,
        maxPages,
      },
    })),
  );

  return {
    queuedStates: jobs.length,
    firstJobId: String(jobs[0]?.id ?? ""),
  };
}
