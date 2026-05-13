import { Router } from "express";
import { authorizeMicrosoft, microsoftCallback } from "../controllers/oauthController.js";
import { asyncHandler } from "../utils/asyncHandler.js";

export const oauthRouter = Router();

oauthRouter.get("/authorize", asyncHandler(authorizeMicrosoft));
oauthRouter.get("/connect", asyncHandler(authorizeMicrosoft));
oauthRouter.get("/callback", asyncHandler(microsoftCallback));
