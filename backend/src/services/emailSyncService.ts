import { prisma } from "../config/database.js";
import { env } from "../config/env.js";
import {
  deltaInboxOnce,
  type ListedMessage,
} from "../integrations/microsoftGraph/emailGraphService.js";
import { logger } from "../utils/logger.js";

export async function recordProcessedMessages(params: {
  microsoftAccountId: string;
  messageIds: string[];
  source: "webhook" | "poll" | "delta";
}): Promise<void> {
  const { microsoftAccountId, messageIds, source } = params;
  if (!messageIds.length) return;

  await prisma.$transaction(
    messageIds.map((graphMessageId) =>
      prisma.processedMessage.upsert({
        where: {
          microsoftAccountId_graphMessageId: { microsoftAccountId, graphMessageId },
        },
        create: { microsoftAccountId, graphMessageId, source },
        update: { source },
      }),
    ),
  );
}

export async function processDeltaForAccount(accountId: string): Promise<void> {
  const account = await prisma.microsoftAccount.findUnique({ where: { id: accountId } });
  if (!account) return;

  let link: string | null | undefined = account.deltaLink ?? undefined;
  let page = await deltaInboxOnce(account, link);

  for (;;) {
    const ids =
      page.value?.map((m: ListedMessage) => m.id).filter(Boolean) ?? [];
    if (ids.length) {
      await recordProcessedMessages({
        microsoftAccountId: account.id,
        messageIds: ids,
        source: "delta",
      });
    }

    if (page["@odata.deltaLink"]) {
      await prisma.microsoftAccount.update({
        where: { id: account.id },
        data: {
          deltaLink: page["@odata.deltaLink"] as string,
          lastPollAt: new Date(),
        },
      });
      break;
    }

    if (page["@odata.nextLink"]) {
      link = page["@odata.nextLink"];
      page = await deltaInboxOnce(account, link);
      continue;
    }

    await prisma.microsoftAccount.update({
      where: { id: account.id },
      data: { lastPollAt: new Date() },
    });
    break;
  }
}

export async function pollAccountsDueForSync(): Promise<void> {
  const intervalMs = env().POLL_INTERVAL_MINUTES * 60 * 1000;
  const cutoff = new Date(Date.now() - intervalMs);

  const accounts = await prisma.microsoftAccount.findMany({
    where: {
      pollingEnabled: true,
      OR: [{ lastPollAt: null }, { lastPollAt: { lt: cutoff } }],
    },
  });

  for (const a of accounts) {
    try {
      await processDeltaForAccount(a.id);
    } catch (err) {
      logger.warn("poll_delta_failed", {
        accountId: a.id,
        error: err instanceof Error ? err.message : String(err),
      });
    }
  }
}
