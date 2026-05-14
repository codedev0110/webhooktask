import type { MicrosoftAccount } from "@prisma/client";
import { createGraphClient, withGraphTiming } from "./graphClient.js";
import { cacheDel, cacheGetJson, cacheSetJson } from "../../services/cacheService.js";
import { logger } from "../../utils/logger.js";

function toRelativeGraphPath(fullOrRelative: string): string {
  try {
    const u = new URL(fullOrRelative);
    let p = u.pathname + u.search;
    if (p.startsWith("/v1.0/")) {
      p = p.slice("/v1.0".length);
    }
    return p;
  } catch {
    return fullOrRelative.startsWith("/") ? fullOrRelative : `/${fullOrRelative}`;
  }
}

export type ListedMessage = {
  id: string;
  subject: string;
  from?: { emailAddress?: { name?: string; address?: string } };
  receivedDateTime?: string;
  bodyPreview?: string;
  isRead?: boolean;
  conversationId?: string;
};

export type MessageDetail = ListedMessage & {
  body?: { contentType?: string; content?: string };
  toRecipients?: Array<{ emailAddress?: { name?: string; address?: string } }>;
};

export async function listInboxMessages(params: {
  account: MicrosoftAccount;
  top: number;
  nextLink?: string | null;
}): Promise<{ messages: ListedMessage[]; nextLink: string | null }> {
  const firstPageKey = `inbox:${params.account.id}:${params.top}:first`;
  if (!params.nextLink) {
    const cached = await cacheGetJson<{
      messages: ListedMessage[];
      nextLink: string | null;
    }>(firstPageKey);
    if (cached) return cached;
  }

  const client = await createGraphClient(params.account);

  // First attempt: try /me/messages (fetch all messages across all folders)
  if (!params.nextLink) {
    try {
      const graphPath = `/me/messages?$top=${params.top}&$orderby=receivedDateTime desc&$select=id,subject,from,receivedDateTime,bodyPreview,isRead,conversationId`;
      const page = await withGraphTiming("list_messages", params.account.id, () =>
        client.api(graphPath).get(),
      );

      logger.info("graph_api_response", {
        accountId: params.account.id,
        pageKeys: Object.keys(page),
        valueType: typeof page.value,
        valueLength: Array.isArray(page.value) ? page.value.length : "not-array",
      });

      console.log('RAW VALUE:', JSON.stringify(page.value, null, 2));

      const messages = Array.isArray(page.value) 
        ? page.value 
        : page.value ? Object.values(page.value) : [];
      const messageList = (messages as ListedMessage[]);
      const next = (page["@odata.nextLink"] as string | undefined) ?? null;
      const result = { messages: messageList, nextLink: next };
      await cacheSetJson(firstPageKey, result, 45);
      return result;
    } catch (err) {
      logger.warn("list_messages_failed", {
        accountId: params.account.id,
        error: err instanceof Error ? err.message : String(err),
      });
    }
  }

  // Second attempt: fetch all folders, find "Inbox", and query its messages
  if (!params.nextLink) {
    try {
      const folders = await withGraphTiming("list_folders", params.account.id, () =>
        client.api("/me/mailFolders").select("id,displayName").get(),
      );

      const inboxFolder = (folders.value ?? []).find(
        (f: { displayName?: string; id?: string }) => f.displayName === "Inbox",
      );

      if (inboxFolder?.id) {
        logger.info("inbox_folder_found", {
          accountId: params.account.id,
          folderId: inboxFolder.id,
        });

        const graphPath = `/me/mailFolders/${inboxFolder.id}/messages?$top=${params.top}&$orderby=receivedDateTime desc&$select=id,subject,from,receivedDateTime,bodyPreview,isRead,conversationId`;
        const page = await withGraphTiming("list_inbox_folder", params.account.id, () =>
          client.api(graphPath).get(),
        );

        logger.info("graph_api_response_folder", {
          accountId: params.account.id,
          pageKeys: Object.keys(page),
          valueType: typeof page.value,
          valueLength: Array.isArray(page.value) ? page.value.length : "not-array",
        });

        console.log('RAW VALUE (FOLDER):', JSON.stringify(page.value, null, 2));

        const messages = Array.isArray(page.value) 
          ? page.value 
          : page.value ? Object.values(page.value) : [];
        const messageList = (messages as ListedMessage[]);
        const next = (page["@odata.nextLink"] as string | undefined) ?? null;
        const result = { messages: messageList, nextLink: next };
        await cacheSetJson(firstPageKey, result, 45);
        return result;
      }
    } catch (err) {
      logger.warn("list_inbox_folder_failed", {
        accountId: params.account.id,
        error: err instanceof Error ? err.message : String(err),
      });
    }
  }

  // Fallback: try /me/messages path
  const graphPath = params.nextLink
    ? toRelativeGraphPath(params.nextLink)
    : `/me/messages?$top=${params.top}&$orderby=receivedDateTime desc&$select=id,subject,from,receivedDateTime,bodyPreview,isRead,conversationId`;

  const page = await withGraphTiming("list_inbox", params.account.id, () =>
    client.api(graphPath).get(),
  );

  console.log('RAW VALUE (FALLBACK):', JSON.stringify(page.value, null, 2));

  const messages = Array.isArray(page.value) 
    ? page.value 
    : page.value ? Object.values(page.value) : [];
  const messageList = (messages as ListedMessage[]);
  const next = (page["@odata.nextLink"] as string | undefined) ?? null;

  const result = { messages: messageList, nextLink: next };
  if (!params.nextLink) {
    await cacheSetJson(firstPageKey, result, 45);
  }
  return result;
}

export async function getMessage(params: {
  account: MicrosoftAccount;
  messageId: string;
}): Promise<MessageDetail> {
  const cacheKey = `msg:${params.account.id}:${params.messageId}`;
  const cached = await cacheGetJson<MessageDetail>(cacheKey);
  if (cached) return cached;

  const client = await createGraphClient(params.account);
  const msg = await withGraphTiming("get_message", params.account.id, () =>
    client
      .api(`/me/messages/${params.messageId}`)
      .select(
        "id,subject,from,toRecipients,receivedDateTime,bodyPreview,isRead,conversationId,body",
      )
      .get(),
  );

  await cacheSetJson(cacheKey, msg as MessageDetail, 60);
  return msg as MessageDetail;
}

export async function sendMail(params: {
  account: MicrosoftAccount;
  subject: string;
  bodyHtml: string;
  toAddresses: string[];
}): Promise<void> {
  const client = await createGraphClient(params.account);
  await withGraphTiming("send_mail", params.account.id, () =>
    client.api("/me/sendMail").post({
      message: {
        subject: params.subject,
        body: { contentType: "HTML", content: params.bodyHtml },
        toRecipients: params.toAddresses.map((address) => ({
          emailAddress: { address },
        })),
      },
      saveToSentItems: true,
    }),
  );
  await cacheDel(`inbox:${params.account.id}:*`);
}

export async function replyToMessage(params: {
  account: MicrosoftAccount;
  messageId: string;
  commentHtml: string;
  replyAll?: boolean;
}): Promise<void> {
  const client = await createGraphClient(params.account);
  const action = params.replyAll ? "replyAll" : "reply";
  await withGraphTiming(`message_${action}`, params.account.id, () =>
    client.api(`/me/messages/${params.messageId}/${action}`).post({
      comment: params.commentHtml,
    }),
  );
  await cacheDel(`inbox:${params.account.id}:*`);
  await cacheDel(`msg:${params.account.id}:${params.messageId}`);
}

/// Delta sync — returns changed messages and updates delta link in DB by caller.
export async function deltaInboxOnce(account: MicrosoftAccount, deltaLink?: string | null) {
  const client = await createGraphClient(account);

  // If we have a delta link, use it directly
  if (deltaLink) {
    const path = toRelativeGraphPath(deltaLink);
    const page = await withGraphTiming("delta_inbox", account.id, () =>
      client.api(path).get(),
    );
    return page as {
      value?: ListedMessage[];
      "@odata.deltaLink"?: string;
      "@odata.nextLink"?: string;
    };
  }

  // First attempt: try /me/messages/delta (fetch changes from all folders)
  try {
    const path = "/me/messages/delta?$select=id,subject,from,receivedDateTime,bodyPreview,isRead";
    const page = await withGraphTiming("delta_messages", account.id, () =>
      client.api(path).get(),
    );

    console.log('RAW DELTA VALUE:', JSON.stringify(page.value, null, 2));

    const messages = Array.isArray(page.value) 
      ? page.value 
      : page.value ? Object.values(page.value) : [];
    if (messages.length > 0 || page["@odata.deltaLink"]) {
      return page as {
        value?: ListedMessage[];
        "@odata.deltaLink"?: string;
        "@odata.nextLink"?: string;
      };
    }
  } catch (err) {
    logger.warn("delta_messages_failed", {
      accountId: account.id,
      error: err instanceof Error ? err.message : String(err),
    });
  }

  // Second attempt: fetch all folders, find "Inbox", and query its delta
  try {
    const folders = await withGraphTiming("list_folders", account.id, () =>
      client.api("/me/mailFolders").select("id,displayName").get(),
    );

    const inboxFolder = (folders.value ?? []).find(
      (f: { displayName?: string; id?: string }) => f.displayName === "Inbox",
    );

    if (inboxFolder?.id) {
      logger.info("inbox_folder_found_delta", {
        accountId: account.id,
        folderId: inboxFolder.id,
      });

      const path = `/me/mailFolders/${inboxFolder.id}/messages/delta?$select=id,subject,from,receivedDateTime,bodyPreview,isRead`;
      const page = await withGraphTiming("delta_inbox_folder", account.id, () =>
        client.api(path).get(),
      );

      console.log('RAW DELTA VALUE (FOLDER):', JSON.stringify(page.value, null, 2));

      return page as {
        value?: ListedMessage[];
        "@odata.deltaLink"?: string;
        "@odata.nextLink"?: string;
      };
    }
  } catch (err) {
    logger.warn("delta_inbox_folder_failed", {
      accountId: account.id,
      error: err instanceof Error ? err.message : String(err),
    });
  }

  // Fallback: try /me/messages/delta path
  const path = "/me/messages/delta?$select=id,subject,from,receivedDateTime,bodyPreview,isRead";
  const page = await withGraphTiming("delta_messages", account.id, () =>
    client.api(path).get(),
  );
  console.log('RAW DELTA VALUE (FALLBACK):', JSON.stringify(page.value, null, 2));
  return page as {
    value?: ListedMessage[];
    "@odata.deltaLink"?: string;
    "@odata.nextLink"?: string;
  };
}

export async function getAllMailFolders(account: MicrosoftAccount): Promise<
  Array<{
    id: string;
    displayName: string;
    totalItemCount?: number;
    unreadItemCount?: number;
  }>
> {
  const client = await createGraphClient(account);

  try {
    const response = await withGraphTiming("list_all_folders", account.id, () =>
      client
        .api("/me/mailFolders")
        .select("id,displayName,totalItemCount,unreadItemCount")
        .get(),
    );

    const folders = (response.value ?? []) as Array<{
      id: string;
      displayName: string;
      totalItemCount?: number;
      unreadItemCount?: number;
    }>;

    logger.info("all_folders_fetched", {
      accountId: account.id,
      folderCount: folders.length,
    });

    return folders;
  } catch (err) {
    logger.error("list_all_folders_failed", {
      accountId: account.id,
      error: err instanceof Error ? err.message : String(err),
    });
    throw err;
  }
}
