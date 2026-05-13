import { Redis } from "ioredis";
import { env } from "../config/env.js";
import { logger } from "../utils/logger.js";

let redis: Redis | null = null;

export function getRedis(): Redis | null {
  const url = env().REDIS_URL;
  if (!url) return null;
  if (!redis) {
    redis = new Redis(url, {
      maxRetriesPerRequest: 2,
    });
    redis.on("error", (err: Error) => logger.warn("redis_error", { message: err.message }));
  }
  return redis;
}

export async function cacheGetJson<T>(key: string): Promise<T | null> {
  const r = getRedis();
  if (!r) return null;
  try {
    const raw = await r.get(key);
    if (!raw) return null;
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

export async function cacheSetJson(key: string, value: unknown, ttlSeconds: number): Promise<void> {
  const r = getRedis();
  if (!r) return;
  try {
    await r.set(key, JSON.stringify(value), "EX", ttlSeconds);
  } catch {
    /* optional cache */
  }
}

export async function cacheDel(patternOrKey: string): Promise<void> {
  const r = getRedis();
  if (!r) return;
  try {
    if (patternOrKey.includes("*")) {
      const keys = await r.keys(patternOrKey);
      if (keys.length) await r.del(...keys);
    } else {
      await r.del(patternOrKey);
    }
  } catch {
    /* optional */
  }
}
