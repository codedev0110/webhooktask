import axios from "axios";
import { env } from "../../config/env.js";
import { GRAPH_SCOPES } from "./msalApp.js";

export type TokenEndpointSuccess = {
  access_token: string;
  refresh_token?: string;
  expires_in: number;
  token_type: string;
  scope?: string;
};

function scopeParam(): string {
  return GRAPH_SCOPES.join(" ");
}

export async function exchangeAuthorizationCode(code: string): Promise<TokenEndpointSuccess> {
  const e = env();
  const tokenEndpoint = `https://login.microsoftonline.com/${e.MICROSOFT_TENANT}/oauth2/v2.0/token`;
  const body = new URLSearchParams({
    client_id: e.MICROSOFT_CLIENT_ID,
    client_secret: e.MICROSOFT_CLIENT_SECRET,
    grant_type: "authorization_code",
    code,
    redirect_uri: e.MICROSOFT_REDIRECT_URI,
    scope: scopeParam(),
  });

  const res = await axios.post<TokenEndpointSuccess>(tokenEndpoint, body.toString(), {
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    validateStatus: () => true,
  });

  if (res.status >= 400) {
    throw new Error(
      `Token endpoint error ${res.status}: ${JSON.stringify(res.data ?? {})}`,
    );
  }

  return res.data;
}

export async function refreshWithRefreshToken(refreshToken: string): Promise<TokenEndpointSuccess> {
  const e = env();
  const tokenEndpoint = `https://login.microsoftonline.com/${e.MICROSOFT_TENANT}/oauth2/v2.0/token`;
  const body = new URLSearchParams({
    client_id: e.MICROSOFT_CLIENT_ID,
    client_secret: e.MICROSOFT_CLIENT_SECRET,
    grant_type: "refresh_token",
    refresh_token: refreshToken,
    scope: scopeParam(),
  });

  const res = await axios.post<TokenEndpointSuccess>(tokenEndpoint, body.toString(), {
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    validateStatus: () => true,
  });

  if (res.status >= 400) {
    throw new Error(
      `Refresh token endpoint error ${res.status}: ${JSON.stringify(res.data ?? {})}`,
    );
  }

  return res.data;
}
