import { Router } from "express";
import { requireAuth } from "../middlewares/authMiddleware.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import { me } from "../controllers/userController.js";
import { listAccounts } from "../controllers/accountController.js";
import {
  getOneMessage,
  listMessages,
  reply,
  sendNewMail,
  debugFolders,
} from "../controllers/emailController.js";

export const apiRouter = Router();

apiRouter.use(requireAuth);

apiRouter.get("/me", asyncHandler(me));
apiRouter.get("/accounts", asyncHandler(listAccounts));
apiRouter.get("/accounts/:accountId/messages", asyncHandler(listMessages));
apiRouter.get("/accounts/:accountId/messages/:messageId", asyncHandler(getOneMessage));
apiRouter.get("/accounts/:accountId/debug-folders", asyncHandler(debugFolders));
apiRouter.post("/accounts/:accountId/send", asyncHandler(sendNewMail));
apiRouter.post("/accounts/:accountId/messages/:messageId/reply", asyncHandler(reply));
