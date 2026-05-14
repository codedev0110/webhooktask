import type { Response } from "express";
import { prisma } from "../config/database.js";
import type { AuthedRequest } from "../middlewares/authMiddleware.js";
import {
  getMessage,
  listInboxMessages,
  replyToMessage,
  sendMail,
  getAllMailFolders,
} from "../integrations/microsoftGraph/emailGraphService.js";
import { TokenRefreshError } from "../services/tokenService.js";
import { z } from "zod";

function paramString(v: string | string[] | undefined): string {
  if (v === undefined) return "";
  return Array.isArray(v) ? (v[0] ?? "") : v;
}

async function loadOwnedAccount(userId: string, accountId: string) {
  const account = await prisma.microsoftAccount.findFirst({
    where: { id: accountId, userId },
  });
  return account;
}

export async function listMessages(req: AuthedRequest, res: Response): Promise<void> {
  const userId = req.auth!.sub;
  const accountId = paramString(req.params.accountId);
  const top = Math.min(Number(req.query.top ?? 25), 50);
  const nextLink =
    typeof req.query.nextLink === "string" ? req.query.nextLink : undefined;

  const account = await loadOwnedAccount(userId, accountId);
  if (!account) {
    res.status(404).json({ error: "Account not found" });
    return;
  }

  try {
    const page = await listInboxMessages({
      account,
      top: Number.isFinite(top) ? top : 25,
      nextLink: nextLink ?? null,
    });
    console.log('MESSAGES RESPONSE:', JSON.stringify(page, null, 2));
    res.json(page);
  } catch (err) {
    if (err instanceof TokenRefreshError) {
      res.status(401).json({ error: err.message, code: err.code });
      return;
    }
    throw err;
  }
}

export async function getOneMessage(req: AuthedRequest, res: Response): Promise<void> {
  const userId = req.auth!.sub;
  const accountId = paramString(req.params.accountId);
  const messageId = paramString(req.params.messageId);

  const account = await loadOwnedAccount(userId, accountId);
  if (!account) {
    res.status(404).json({ error: "Account not found" });
    return;
  }

  try {
    const msg = await getMessage({ account, messageId });
    res.json(msg);
  } catch (err) {
    if (err instanceof TokenRefreshError) {
      res.status(401).json({ error: err.message, code: err.code });
      return;
    }
    throw err;
  }
}

const sendSchema = z.object({
  subject: z.string().min(1),
  bodyHtml: z.string().min(1),
  to: z.array(z.string().email()).min(1),
});

export async function sendNewMail(req: AuthedRequest, res: Response): Promise<void> {
  const userId = req.auth!.sub;
  const accountId = paramString(req.params.accountId);
  const parsed = sendSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.flatten() });
    return;
  }

  const account = await loadOwnedAccount(userId, accountId);
  if (!account) {
    res.status(404).json({ error: "Account not found" });
    return;
  }

  await sendMail({
    account,
    subject: parsed.data.subject,
    bodyHtml: parsed.data.bodyHtml,
    toAddresses: parsed.data.to,
  });
  res.status(204).end();
}

const replySchema = z.object({
  commentHtml: z.string().min(1),
  replyAll: z.boolean().optional(),
});

export async function reply(req: AuthedRequest, res: Response): Promise<void> {
  const userId = req.auth!.sub;
  const accountId = paramString(req.params.accountId);
  const messageId = paramString(req.params.messageId);
  const parsed = replySchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.flatten() });
    return;
  }

  const account = await loadOwnedAccount(userId, accountId);
  if (!account) {
    res.status(404).json({ error: "Account not found" });
    return;
  }

  await replyToMessage({
    account,
    messageId,
    commentHtml: parsed.data.commentHtml,
    replyAll: parsed.data.replyAll,
  });
  res.status(204).end();
}

export async function debugFolders(req: AuthedRequest, res: Response): Promise<void> {
  const userId = req.auth!.sub;
  const accountId = paramString(req.params.accountId);

  const account = await loadOwnedAccount(userId, accountId);
  if (!account) {
    res.status(404).json({ error: "Account not found" });
    return;
  }

  try {
    const folders = await getAllMailFolders(account);
    res.json({ folders });
  } catch (err) {
    if (err instanceof TokenRefreshError) {
      res.status(401).json({ error: err.message, code: err.code });
      return;
    }
    throw err;
  }
}
