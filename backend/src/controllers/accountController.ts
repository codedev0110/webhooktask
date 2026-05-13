import type { Response } from "express";
import { prisma } from "../config/database.js";
import type { AuthedRequest } from "../middlewares/authMiddleware.js";

export async function listAccounts(req: AuthedRequest, res: Response): Promise<void> {
  const userId = req.auth!.sub;
  const accounts = await prisma.microsoftAccount.findMany({
    where: { userId },
    select: {
      id: true,
      email: true,
      displayName: true,
      graphSubscriptionId: true,
      graphSubscriptionExpiry: true,
      pollingEnabled: true,
      webhookFailureCount: true,
      lastPollAt: true,
      createdAt: true,
    },
    orderBy: { createdAt: "desc" },
  });

  res.json({
    accounts: accounts.map((a) => ({
      ...a,
      webhookActive: Boolean(a.graphSubscriptionId && a.graphSubscriptionExpiry),
    })),
  });
}
