import crypto from "node:crypto";
import jwt from "jsonwebtoken";
import { env } from "../config/env.js";

export type JwtPayload = {
  sub: string;
  email: string;
};

export function signSessionToken(payload: JwtPayload): string {
  return jwt.sign(payload, env().JWT_SECRET, {
    expiresIn: "7d",
    issuer: "email-management-api",
    algorithm: "HS256",
  });
}

export function verifySessionToken(token: string): JwtPayload {
  const decoded = jwt.verify(token, env().JWT_SECRET, {
    issuer: "email-management-api",
    algorithms: ["HS256"],
  });
  if (typeof decoded === "string" || !decoded.sub || !decoded.email) {
    throw new Error("Invalid token payload");
  }
  return { sub: decoded.sub, email: decoded.email };
}

export function signOAuthState(): string {
  return jwt.sign({ purpose: "microsoft_oauth", n: crypto.randomUUID() }, env().JWT_SECRET, {
    expiresIn: "15m",
    issuer: "email-management-api",
    algorithm: "HS256",
  });
}

export function verifyOAuthState(state: string): void {
  const decoded = jwt.verify(state, env().JWT_SECRET, {
    issuer: "email-management-api",
    algorithms: ["HS256"],
  }) as jwt.JwtPayload & { purpose?: string };
  if (decoded.purpose !== "microsoft_oauth") {
    throw new Error("Invalid OAuth state purpose");
  }
}
