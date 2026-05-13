import cron from "node-cron";
import { env } from "../config/env.js";
import { renewExpiringSubscriptions } from "../services/graphSubscriptionService.js";
import { pollAccountsDueForSync } from "../services/emailSyncService.js";
import { logger } from "../utils/logger.js";

let pollTimer: NodeJS.Timeout | null = null;

export function startScheduler(): void {
  cron.schedule("0 */6 * * *", () => {
    void renewExpiringSubscriptions().catch((err) =>
      logger.error("cron_subscription_renew_failed", {
        error: err instanceof Error ? err.message : String(err),
      }),
    );
  });

  const intervalMs = env().POLL_INTERVAL_MINUTES * 60 * 1000;
  pollTimer = setInterval(() => {
    void pollAccountsDueForSync().catch((err) =>
      logger.error("poll_tick_failed", {
        error: err instanceof Error ? err.message : String(err),
      }),
    );
  }, intervalMs);

  void renewExpiringSubscriptions().catch(() => undefined);
  void pollAccountsDueForSync().catch(() => undefined);

  logger.info("scheduler_started", {
    pollIntervalMinutes: env().POLL_INTERVAL_MINUTES,
  });
}

export function stopScheduler(): void {
  if (pollTimer) clearInterval(pollTimer);
}
