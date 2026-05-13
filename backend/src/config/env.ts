import { config as loadEnv } from "dotenv";
import { z } from "zod";

loadEnv();

const envSchema = z.object({
  NODE_ENV: z.enum(["development", "production", "test"]).default("development"),
  PORT: z.coerce.number().default(3000),
  DATABASE_URL: z.string().min(1),

  MICROSOFT_CLIENT_ID: z.string().min(1),
  MICROSOFT_CLIENT_SECRET: z.string().min(1),
  MICROSOFT_TENANT: z.string().default("common"),
  MICROSOFT_REDIRECT_URI: z
    .string()
    .url()
    .default("http://localhost:3000/omnichannel/emails/microsoft/callback"),

  JWT_SECRET: z.string().min(32, "JWT_SECRET must be at least 32 characters"),
  TOKEN_ENCRYPTION_KEY: z
    .string()
    .length(64, "TOKEN_ENCRYPTION_KEY must be 64 hex chars (32 bytes)"),

  FRONTEND_URL: z.string().url().default("http://localhost:5173"),

  /// Public URL where Microsoft Graph can POST webhooks (HTTPS in prod; ngrok/Azure tunnel for dev).
  PUBLIC_WEBHOOK_BASE_URL: z.string().url().optional(),

  REDIS_URL: z.string().optional(),

  POLL_INTERVAL_MINUTES: z.coerce.number().min(1).max(60).default(5),
  SUBSCRIPTION_RENEW_HOURS_BEFORE_EXPIRY: z.coerce.number().min(1).max(72).default(12),

  LOG_LEVEL: z.string().default("info"),
});

export type Env = z.infer<typeof envSchema>;

let cached: Env | null = null;

export function env(): Env {
  if (cached) return cached;
  const parsed = envSchema.safeParse(process.env);
  if (!parsed.success) {
    // eslint-disable-next-line no-console
    console.error(parsed.error.flatten().fieldErrors);
    throw new Error("Invalid environment configuration");
  }
  cached = parsed.data;
  return cached;
}
