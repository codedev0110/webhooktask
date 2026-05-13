import winston from "winston";
import { env } from "../config/env.js";

const { combine, timestamp, errors, json, colorize, printf } = winston.format;

const devFormat = printf(({ level, message, stack, ...meta }) => {
  const metaStr = Object.keys(meta).length ? ` ${JSON.stringify(meta)}` : "";
  return `${level}: ${stack ?? message}${metaStr}`;
});

export const logger = winston.createLogger({
  level: env().LOG_LEVEL,
  format: combine(errors({ stack: true }), timestamp(), json()),
  defaultMeta: { service: "email-management-api" },
  transports: [
    new winston.transports.Console({
      format:
        env().NODE_ENV === "production"
          ? combine(timestamp(), json())
          : combine(colorize(), timestamp(), devFormat),
    }),
  ],
});

export function logGraphCall(
  operation: string,
  meta: Record<string, unknown>,
  durationMs?: number,
): void {
  logger.info("graph_call", {
    operation,
    ...meta,
    durationMs,
  });
}
