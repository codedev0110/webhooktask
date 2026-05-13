import { prisma } from "../config/database.js";
import { cacheDel } from "./cacheService.js";
import { recordProcessedMessages } from "./emailSyncService.js";
import { hmacClientState, timingSafeEqualStr } from "../utils/cryptoTokens.js";
import { logger } from "../utils/logger.js";

type GraphNotificationItem = {
  subscriptionId?: string;
  clientState?: string;
  changeType?: string;
  resource?: string;
  resourceData?: { id?: string; "@odata.type"?: string };
};

export async function handleGraphNotifications(payload: {
  value?: GraphNotificationItem[];
}): Promise<{ processed: number; errors: number }> {
  let processed = 0;
  let errors = 0;

  const items = payload.value ?? [];
  for (const item of items) {
    try {
      const subId = item.subscriptionId;
      if (!subId) continue;

      const account = await prisma.microsoftAccount.findFirst({
        where: { graphSubscriptionId: subId },
      });
      if (!account) {
        logger.warn("webhook_unknown_subscription", { subscriptionId: subId });
        continue;
      }

      const expectedClientState = hmacClientState(
        account.id,
        account.subscriptionClientStateSecret,
      );
      if (
        item.clientState &&
        !timingSafeEqualStr(item.clientState, expectedClientState)
      ) {
        logger.warn("webhook_client_state_mismatch", { accountId: account.id });
        await registerWebhookFailure(account.id);
        errors += 1;
        continue;
      }

      const messageId = item.resourceData?.id;
      if (messageId) {
        await recordProcessedMessages({
          microsoftAccountId: account.id,
          messageIds: [messageId],
          source: "webhook",
        });
        await cacheDel(`inbox:${account.id}:*`);
        await prisma.microsoftAccount.update({
          where: { id: account.id },
          data: {
            webhookFailureCount: 0,
            lastPollAt: new Date(),
          },
        });
      }

      processed += 1;
    } catch (err) {
      errors += 1;
      logger.error("webhook_item_failed", {
        error: err instanceof Error ? err.message : String(err),
      });
    }
  }

  return { processed, errors };
}

export async function registerWebhookFailure(accountId: string): Promise<void> {
  const acc = await prisma.microsoftAccount.update({
    where: { id: accountId },
    data: { webhookFailureCount: { increment: 1 } },
  });
  if (acc.webhookFailureCount >= 3) {
    await prisma.microsoftAccount.update({
      where: { id: accountId },
      data: { pollingEnabled: true },
    });
    logger.warn("webhook_failover_to_polling", { accountId });
  }
}
