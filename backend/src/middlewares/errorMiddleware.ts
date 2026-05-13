import type { NextFunction, Request, Response } from "express";
import { TokenRefreshError } from "../services/tokenService.js";
import { logger } from "../utils/logger.js";

export function errorMiddleware(
  err: unknown,
  _req: Request,
  res: Response,
  _next: NextFunction,
): void {
  if (err instanceof TokenRefreshError) {
    res.status(401).json({ error: err.message, code: err.code });
    return;
  }

  const message = err instanceof Error ? err.message : "Internal server error";
  logger.error("unhandled_error", {
    message,
    stack: err instanceof Error ? err.stack : undefined,
  });

  if (!res.headersSent) {
    res.status(500).json({ error: "Internal server error" });
  }
}
