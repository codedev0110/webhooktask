import type { NextFunction, Response } from "express";
import type { Request } from "express";
import { verifySessionToken, type JwtPayload } from "../services/authTokenService.js";

export type AuthedRequest = Request & { auth?: JwtPayload };

export function requireAuth(req: AuthedRequest, res: Response, next: NextFunction): void {
  const header = req.headers.authorization;
  if (!header?.startsWith("Bearer ")) {
    res.status(401).json({ error: "Missing bearer token" });
    return;
  }
  const token = header.slice("Bearer ".length).trim();
  try {
    req.auth = verifySessionToken(token);
    next();
  } catch {
    res.status(401).json({ error: "Invalid or expired session" });
  }
}
