import type { Response } from "express";
import { prisma } from "../config/database.js";
import type { AuthedRequest } from "../middlewares/authMiddleware.js";

export async function me(req: AuthedRequest, res: Response): Promise<void> {
  const userId = req.auth!.sub;
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { id: true, email: true, name: true, createdAt: true },
  });
  if (!user) {
    res.status(404).json({ error: "User not found" });
    return;
  }
  res.json({ user });
}
