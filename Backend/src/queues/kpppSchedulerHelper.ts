import { kpppSyncQueue, type KpppSyncJobPayload } from "./ingestionQueues";
import { getOrCreateKpppConfig, syncKpppTenders } from "../services/kppp.service";

export { getOrCreateKpppConfig, syncKpppTenders, type KpppSyncJobPayload };

export async function registerKpppSchedulers() {
  const cfg = await getOrCreateKpppConfig();
  const s = cfg.schedules || {};

  if (cfg.paused) {
    await Promise.all([
      kpppSyncQueue.removeJobScheduler("kppp-new-tenders"),
      kpppSyncQueue.removeJobScheduler("kppp-deadline-changes"),
      kpppSyncQueue.removeJobScheduler("kppp-status-changes"),
      kpppSyncQueue.removeJobScheduler("kppp-historical-daily"),
      kpppSyncQueue.removeJobScheduler("kppp-reconciliation-weekly"),
    ]).catch(() => undefined);
    return;
  }

  await kpppSyncQueue.upsertJobScheduler(
    "kppp-new-tenders",
    { every: (s.newTendersMinutes ?? 30) * 60 * 1000 },
    {
      name: "kppp-new-tenders",
      data: { triggerType: "scheduled", mode: "new_tenders", maxPages: 3 },
    },
  );

  await kpppSyncQueue.upsertJobScheduler(
    "kppp-deadline-changes",
    { every: (s.deadlineChangesMinutes ?? 60) * 60 * 1000 },
    {
      name: "kppp-deadline-changes",
      data: { triggerType: "scheduled", mode: "deadline_changes", maxPages: 5 },
    },
  );

  await kpppSyncQueue.upsertJobScheduler(
    "kppp-status-changes",
    { every: (s.statusChangesMinutes ?? 360) * 60 * 1000 },
    {
      name: "kppp-status-changes",
      data: { triggerType: "scheduled", mode: "status_changes", maxPages: 5 },
    },
  );

  await kpppSyncQueue.upsertJobScheduler(
    "kppp-historical-daily",
    { every: (s.historicalDailyMinutes ?? 1440) * 60 * 1000 },
    {
      name: "kppp-historical-daily",
      data: { triggerType: "scheduled", mode: "historical", maxPages: 10 },
    },
  );

  await kpppSyncQueue.upsertJobScheduler(
    "kppp-reconciliation-weekly",
    { every: (s.reconciliationWeeklyMinutes ?? 10080) * 60 * 1000 },
    {
      name: "kppp-reconciliation-weekly",
      data: { triggerType: "scheduled", mode: "reconciliation", maxPages: 15 },
    },
  );
}
