import crypto from "node:crypto";
import { SystemLock } from "../models/SystemLock";
import { ApiError } from "../utils/ApiError";

const LOCK_KEY = "admin-superadmin-management";
const LOCK_DURATION_MS = 60_000;
const RENEW_INTERVAL_MS = 15_000;

// Acquire the shared database lock
async function acquireAdminLock(): Promise<string> {
  const ownerToken = crypto.randomUUID();
  const now = new Date();

  const lockedUntil = new Date(now.getTime() + LOCK_DURATION_MS);

  const existingLock = await SystemLock.findOneAndUpdate(
    {
      key: LOCK_KEY,
      lockedUntil: { $lte: now },
    },
    {
      $set: {
        ownerToken,
        lockedUntil,
      },
    },
    { new: true },
  );

  if (existingLock) {
    return ownerToken;
  }

  try {
    await SystemLock.create({
      key: LOCK_KEY,
      ownerToken,
      lockedUntil,
    });

    return ownerToken;
  } catch (error) {
    if (
      error &&
      typeof error === "object" &&
      "code" in error &&
      error.code === 11000
    ) {
      throw new ApiError(
        409,
        "Another admin operation is in progress. Please try again.",
        "ADMIN_OPERATION_IN_PROGRESS",
      );
    }

    throw error;
  }
}

// Release only the lock owned by this request
async function releaseAdminLock(ownerToken: string): Promise<void> {
  await SystemLock.deleteOne({
    key: LOCK_KEY,
    ownerToken,
  });
}

// Run a sensitive admin operation while holding the lock
export async function withAdminLock<T>(
  operation: (assertLockOwned: () => void) => Promise<T>,
): Promise<T> {
  const ownerToken = await acquireAdminLock();

  let lockLost = false;
  let stopped = false;

  let renewalTimer: ReturnType<typeof setTimeout> | undefined;

  const assertLockOwned = () => {
    if (lockLost) {
      throw new ApiError(
        409,
        "Admin operation lock was lost. Please retry.",
        "ADMIN_LOCK_LOST",
      );
    }
  };

  // Schedule the next renewal only after the current one completes
  const scheduleRenewal = () => {
    renewalTimer = setTimeout(async () => {
      if (stopped) return;

      try {
        const result = await SystemLock.updateOne(
          {
            key: LOCK_KEY,
            ownerToken,
          },
          {
            $set: {
              lockedUntil: new Date(Date.now() + LOCK_DURATION_MS),
            },
          },
        );

        if (result.matchedCount !== 1) {
          lockLost = true;
          return;
        }
      } catch {
        lockLost = true;
        return;
      }

      if (!stopped && !lockLost) {
        scheduleRenewal();
      }
    }, RENEW_INTERVAL_MS);

    renewalTimer.unref();
  };

  try {
    scheduleRenewal();

    assertLockOwned();

    const result = await operation(assertLockOwned);

    assertLockOwned();

    return result;
  } finally {
    stopped = true;

    if (renewalTimer) {
      clearTimeout(renewalTimer);
    }

    await releaseAdminLock(ownerToken);
  }
}
