import { Client } from "@microsoft/microsoft-graph-client";
import "isomorphic-fetch";
import type { MicrosoftAccount } from "@prisma/client";
import { getValidAccessToken } from "../../services/tokenService.js";
import { logGraphCall } from "../../utils/logger.js";

export async function createGraphClient(account: MicrosoftAccount): Promise<Client> {
  return Client.initWithMiddleware({
    authProvider: {
      getAccessToken: async () => getValidAccessToken(account),
    },
    defaultVersion: "v1.0",
  });
}

export async function withGraphTiming<T>(
  operation: string,
  accountId: string,
  fn: () => Promise<T>,
): Promise<T> {
  const start = Date.now();
  try {
    const result = await fn();
    logGraphCall(operation, { accountId }, Date.now() - start);
    return result;
  } catch (err) {
    logGraphCall(`${operation}_error`, {
      accountId,
      error: err instanceof Error ? err.message : String(err),
    });
    throw err;
  }
}
