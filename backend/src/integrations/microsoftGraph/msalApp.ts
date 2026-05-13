import { ConfidentialClientApplication } from "@azure/msal-node";
import { env } from "../../config/env.js";

let app: ConfidentialClientApplication | null = null;

export const GRAPH_SCOPES = [
  "offline_access",
  "openid",
  "profile",
  "User.Read",
  "Mail.Read",
  "Mail.ReadWrite",
  "Mail.Send",
];

export function getMsalApp(): ConfidentialClientApplication {
  if (!app) {
    const e = env();
    app = new ConfidentialClientApplication({
      auth: {
        clientId: e.MICROSOFT_CLIENT_ID,
        clientSecret: e.MICROSOFT_CLIENT_SECRET,
        authority: `https://login.microsoftonline.com/${e.MICROSOFT_TENANT}`,
      },
    });
  }
  return app;
}
