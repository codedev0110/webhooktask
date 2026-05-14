import { Router } from "express";
import { asyncHandler } from "../utils/asyncHandler.js";
import { getMicrosoftAuthUrl } from "../controllers/oauthController.js";

export const authRouter = Router();

authRouter.get("/microsoft", asyncHandler(getMicrosoftAuthUrl));
