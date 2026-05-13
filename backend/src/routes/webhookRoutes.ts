import { Router } from "express";
import { handleGraphNotifications } from "../services/webhookNotificationService.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import type { Request, Response } from "express";

export const webhookRouter = Router();

webhookRouter.post(
  "/",
  asyncHandler(async (req: Request, res: Response) => {
    const validationToken =
      typeof req.query.validationToken === "string" ? req.query.validationToken : undefined;
    if (validationToken) {
      res.status(200).type("text/plain").send(validationToken);
      return;
    }

    const result = await handleGraphNotifications(req.body ?? {});
    res.status(202).json({ accepted: true, ...result });
  }),
);
