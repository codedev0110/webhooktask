import type { MicrosoftAccount } from "@prisma/client";
import { createGraphClient, withGraphTiming } from "./graphClient.js";
import { cacheDel, cacheGetJson, cacheSetJson } from "../../services/cacheService.js";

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
  const graphPath = params.nextLink
    ? toRelativeGraphPath(params.nextLink)
    : `/me/mailFolders/inbox/messages?$top=${params.top}&$orderby=receivedDateTime desc&$select=id,subject,from,receivedDateTime,bodyPreview,isRead,conversationId`;

  const page = await withGraphTiming("list_inbox", params.account.id, () =>
    client.api(graphPath).get(),
  );

  const messages = (page.value ?? []) as ListedMessage[];
  const next = (page["@odata.nextLink"] as string | undefined) ?? null;

  const result = { messages, nextLink: next };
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
  const path = deltaLink
    ? toRelativeGraphPath(deltaLink)
    : "/me/mailFolders/inbox/messages/delta?$select=id,subject,from,receivedDateTime,bodyPreview,isRead";
  const page = await withGraphTiming("delta_inbox", account.id, () =>
    client.api(path).get(),
  );
  return page as {
    value?: ListedMessage[];
    "@odata.deltaLink"?: string;
    "@odata.nextLink"?: string;
  };
}
