import type { Request, Response } from "express";
import { prisma } from "../config/database.js";
import { env } from "../config/env.js";
import { getMsalApp, GRAPH_SCOPES } from "../integrations/microsoftGraph/msalApp.js";
import { exchangeAuthorizationCode } from "../integrations/microsoftGraph/oauthTokenEndpoint.js";
import { createBootstrapGraphClient } from "../integrations/microsoftGraph/bootstrapGraphClient.js";
import { createOrReplaceSubscription } from "../services/graphSubscriptionService.js";
import { processDeltaForAccount } from "../services/emailSyncService.js";
import { encryptString } from "../utils/cryptoTokens.js";
import {
  signOAuthState,
  verifyOAuthState,
  signSessionToken,
} from "../services/authTokenService.js";
import { logger } from "../utils/logger.js";

export async function authorizeMicrosoft(_req: Request, res: Response): Promise<void> {
  const state = signOAuthState();
  const msal = getMsalApp();
  const url = await msal.getAuthCodeUrl({
    scopes: GRAPH_SCOPES,
    redirectUri: env().MICROSOFT_REDIRECT_URI,
    state,
    prompt: "consent",
  });
  res.redirect(url);
}

export async function getMicrosoftAuthUrl(_req: Request, res: Response): Promise<void> {
  const state = signOAuthState();
  const msal = getMsalApp();
  const url = await msal.getAuthCodeUrl({
    scopes: GRAPH_SCOPES,
    redirectUri: env().MICROSOFT_REDIRECT_URI,
    state,
    prompt: "consent",
  });
  res.json({ url });
}

export async function microsoftCallback(req: Request, res: Response): Promise<void> {
  const { code, state, error, error_description: errorDescription } = req.query;

  if (error) {
    logger.warn("oauth_error", { error, errorDescription });
    res.redirect(
      `${env().FRONTEND_URL}/login?error=${encodeURIComponent(String(error))}`,
    );
    return;
  }

  if (!code || typeof code !== "string" || !state || typeof state !== "string") {
    res.status(400).send("Missing code or state");
    return;
  }

  try {
    verifyOAuthState(state);
  } catch {
    res.status(400).send("Invalid OAuth state");
    return;
  }

  try {
    const auth = await exchangeAuthorizationCode(code);

    const access = auth.access_token;
    const refresh = auth.refresh_token;
    if (!access || !refresh) {
      throw new Error("Missing access or refresh token from Microsoft");
    }

    const bootstrap = createBootstrapGraphClient(access);
    const me = await bootstrap.api("/me").select("id,mail,userPrincipalName,displayName").get();
    const email = (me.mail ?? me.userPrincipalName) as string;
    const microsoftUserId = me.id as string;

    logger.info("oauth_me_details", {
      microsoftUserId,
      mail: me.mail,
      userPrincipalName: me.userPrincipalName,
      displayName: me.displayName,
      selectedEmail: email,
    });

    const user = await prisma.user.upsert({
      where: { email },
      create: {
        email,
        name: (me.displayName as string | undefined) ?? email,
      },
      update: {
        name: (me.displayName as string | undefined) ?? undefined,
      },
    });

    const expiresOn = new Date(Date.now() + auth.expires_in * 1000);

    const account = await prisma.microsoftAccount.upsert({
      where: {
        userId_microsoftUserId: { userId: user.id, microsoftUserId },
      },
      create: {
        userId: user.id,
        microsoftUserId,
        email,
        displayName: (me.displayName as string | undefined) ?? null,
        encryptedRefreshToken: encryptString(refresh),
        encryptedAccessToken: encryptString(access),
        accessTokenExpiresAt: expiresOn,
      },
      update: {
        email,
        displayName: (me.displayName as string | undefined) ?? null,
        encryptedRefreshToken: encryptString(refresh),
        encryptedAccessToken: encryptString(access),
        accessTokenExpiresAt: expiresOn,
      },
    });

    const refreshed = await prisma.microsoftAccount.findUniqueOrThrow({
      where: { id: account.id },
    });

    const subResult = await createOrReplaceSubscription(refreshed);
    if (!subResult.ok) {
      logger.warn("subscription_not_active", {
        accountId: account.id,
        reason: subResult.reason,
      });
    }

    try {
      await processDeltaForAccount(account.id);
    } catch (err) {
      logger.warn("initial_delta_failed", {
        accountId: account.id,
        error: err instanceof Error ? err.message : String(err),
      });
    }

    const token = signSessionToken({ sub: user.id, email: user.email });
    const redirect = new URL("/auth/callback", env().FRONTEND_URL);
    redirect.searchParams.set("session", token);
    res.redirect(redirect.toString());
  } catch (err) {
    logger.error("oauth_callback_failed", {
      error: err instanceof Error ? err.message : String(err),
    });
    res.redirect(
      `${env().FRONTEND_URL}/login?error=${encodeURIComponent("oauth_failed")}`,
    );
  }
}
