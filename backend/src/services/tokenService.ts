import type { MicrosoftAccount } from "@prisma/client";
import { prisma } from "../config/database.js";
import { decryptString, encryptString } from "../utils/cryptoTokens.js";
import { refreshWithRefreshToken } from "../integrations/microsoftGraph/oauthTokenEndpoint.js";
import { logger } from "../utils/logger.js";

const ACCESS_TOKEN_BUFFER_MS = 60_000;

export class TokenRefreshError extends Error {
  constructor(
    message: string,
    public readonly code: "invalid_grant" | "unknown",
  ) {
    super(message);
    this.name = "TokenRefreshError";
  }
}

export async function persistTokensAfterAuth(params: {
  accountId: string;
  accessToken: string;
  refreshToken: string;
  expiresOn: Date | null;
}): Promise<void> {
  await prisma.microsoftAccount.update({
    where: { id: params.accountId },
    data: {
      encryptedAccessToken: encryptString(params.accessToken),
      encryptedRefreshToken: encryptString(params.refreshToken),
      accessTokenExpiresAt: params.expiresOn,
    },
  });
}

export async function getValidAccessToken(account: MicrosoftAccount): Promise<string> {
  const now = Date.now();
  const expiresAt = account.accessTokenExpiresAt?.getTime() ?? 0;
  if (
    account.encryptedAccessToken &&
    expiresAt - ACCESS_TOKEN_BUFFER_MS > now
  ) {
    return decryptString(account.encryptedAccessToken);
  }

  const refresh = decryptString(account.encryptedRefreshToken);
  try {
    const result = await refreshWithRefreshToken(refresh);
    if (!result.access_token) throw new Error("No access token from refresh");

    const expiresOn = new Date(Date.now() + result.expires_in * 1000);
    await prisma.microsoftAccount.update({
      where: { id: account.id },
      data: {
        encryptedAccessToken: encryptString(result.access_token),
        encryptedRefreshToken: result.refresh_token
          ? encryptString(result.refresh_token)
          : account.encryptedRefreshToken,
        accessTokenExpiresAt: expiresOn,
      },
    });
    return result.access_token;
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err);
    logger.warn("token_refresh_failed", { accountId: account.id, error: msg });
    const invalid =
      /invalid_grant|interaction_required|consent_required/i.test(msg) ||
      (typeof err === "object" &&
        err !== null &&
        "errorCode" in err &&
        String((err as { errorCode?: string }).errorCode).includes("invalid_grant"));

    if (invalid) {
      await prisma.microsoftAccount.update({
        where: { id: account.id },
        data: { encryptedAccessToken: null, accessTokenExpiresAt: null },
      });
      throw new TokenRefreshError("Refresh token invalid or revoked — reconnect Outlook.", "invalid_grant");
    }
    throw new TokenRefreshError(msg, "unknown");
  }
}
