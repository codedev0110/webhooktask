import pRetry from "p-retry";
import type { MicrosoftAccount } from "@prisma/client";
import { prisma } from "../config/database.js";
import { env } from "../config/env.js";
import { createGraphClient, withGraphTiming } from "../integrations/microsoftGraph/graphClient.js";
import { hmacClientState } from "../utils/cryptoTokens.js";
import { logger } from "../utils/logger.js";

/// Graph allows up to ~70 hours for mail message subscriptions (docs vary by SKU).
const SUBSCRIPTION_TTL_MS = 60 * 60 * 1000 * 48;

function notificationUrl(): string | null {
  const base = env().PUBLIC_WEBHOOK_BASE_URL;
  if (!base) return null;
  return new URL("/webhook/microsoft", base.endsWith("/") ? base : `${base}/`).toString();
}

export async function createOrReplaceSubscription(
  account: MicrosoftAccount,
): Promise<{ ok: true } | { ok: false; reason: string }> {
  const url = notificationUrl();
  if (!url) {
    logger.warn("subscription_skipped_no_public_url", { accountId: account.id });
    await prisma.microsoftAccount.update({
      where: { id: account.id },
      data: { pollingEnabled: true },
    });
    return { ok: false, reason: "PUBLIC_WEBHOOK_BASE_URL not set — using polling fallback." };
  }

  const client = await createGraphClient(account);
  const clientState = hmacClientState(
    account.id,
    account.subscriptionClientStateSecret,
  );

  const expiration = new Date(Date.now() + SUBSCRIPTION_TTL_MS).toISOString();
  const resource = `users/${account.microsoftUserId}/mailFolders('inbox')/messages`;

  try {
    if (account.graphSubscriptionId) {
      await pRetry(
        async () => {
          await withGraphTiming("delete_subscription", account.id, () =>
            client.api(`/subscriptions/${account.graphSubscriptionId}`).delete(),
          );
        },
        { retries: 2, factor: 2, minTimeout: 500 },
      ).catch(() =>
        logger.warn("subscription_delete_failed_ignored", {
          accountId: account.id,
          subscriptionId: account.graphSubscriptionId,
        }),
      );
    }

    const sub = await pRetry(
      async () =>
        withGraphTiming("create_subscription", account.id, () =>
          client.api("/subscriptions").post({
            changeType: "created,updated",
            notificationUrl: url,
            resource,
            expirationDateTime: expiration,
            clientState,
          }),
        ),
      { retries: 3, factor: 2, minTimeout: 1000 },
    );

    const subId = sub.id as string;
    const exp = new Date(sub.expirationDateTime as string);

    await prisma.microsoftAccount.update({
      where: { id: account.id },
      data: {
        graphSubscriptionId: subId,
        graphSubscriptionExpiry: exp,
        pollingEnabled: false,
        webhookFailureCount: 0,
      },
    });

    logger.info("subscription_created", { accountId: account.id, subscriptionId: subId });
    return { ok: true };
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    logger.error("subscription_create_failed", { accountId: account.id, error: msg });
    await prisma.microsoftAccount.update({
      where: { id: account.id },
      data: { pollingEnabled: true },
    });
    return { ok: false, reason: msg };
  }
}

export async function renewExpiringSubscriptions(): Promise<void> {
  const hours = env().SUBSCRIPTION_RENEW_HOURS_BEFORE_EXPIRY;
  const threshold = new Date(Date.now() + hours * 60 * 60 * 1000);

  const accounts = await prisma.microsoftAccount.findMany({
    where: {
      graphSubscriptionId: { not: null },
      graphSubscriptionExpiry: { lt: threshold },
    },
  });

  for (const a of accounts) {
    const full = await prisma.microsoftAccount.findUnique({ where: { id: a.id } });
    if (!full || !full.graphSubscriptionId) continue;
    await createOrReplaceSubscription(full);
  }
}
