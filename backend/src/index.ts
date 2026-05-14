import "dotenv/config";
import compression from "compression";
import cookieParser from "cookie-parser";
import cors from "cors";
import express from "express";
import rateLimit from "express-rate-limit";
import helmet from "helmet";
import { env } from "./config/env.js";
import { connectDatabase, disconnectDatabase } from "./config/database.js";
import { apiRouter } from "./routes/apiRoutes.js";
import { authRouter } from "./routes/authRoutes.js";
import { oauthRouter } from "./routes/oauthRoutes.js";
import { webhookRouter } from "./routes/webhookRoutes.js";
import { errorMiddleware } from "./middlewares/errorMiddleware.js";
import { logger } from "./utils/logger.js";
import { startScheduler, stopScheduler } from "./workers/scheduler.js";

const app = express();
const e = env();

app.set("trust proxy", 1);

app.use(helmet());
app.use(
  cors({
    origin: e.FRONTEND_URL,
    credentials: true,
  }),
);
app.use(compression());
app.use(cookieParser());

const webhookLimiter = rateLimit({
  windowMs: 60_000,
  max: 600,
  standardHeaders: true,
  legacyHeaders: false,
});

const apiLimiter = rateLimit({
  windowMs: 15 * 60_000,
  max: 900,
  standardHeaders: true,
  legacyHeaders: false,
});

app.get("/health", (_req, res) => {
  res.json({ ok: true, service: "email-management-api" });
});

app.use("/webhook/microsoft", webhookLimiter, express.json({ limit: "2mb" }), webhookRouter);

app.use(express.json({ limit: "1mb" }));

app.use("/omnichannel/emails/microsoft", oauthRouter);

app.use("/api/auth", authRouter);
app.use("/api/v1", apiLimiter, apiRouter);

app.use(errorMiddleware);

async function main(): Promise<void> {
  await connectDatabase();
  startScheduler();

  app.listen(e.PORT, () => {
    logger.info("http_listen", { port: e.PORT, env: e.NODE_ENV });
  });
}

void main();

const shutdown = async (signal: string) => {
  logger.info("shutdown", { signal });
  stopScheduler();
  await disconnectDatabase();
  process.exit(0);
};

process.on("SIGINT", () => void shutdown("SIGINT"));
process.on("SIGTERM", () => void shutdown("SIGTERM"));
