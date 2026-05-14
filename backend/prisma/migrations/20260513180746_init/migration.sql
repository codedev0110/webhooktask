-- CreateTable
CREATE TABLE "User" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "email" TEXT NOT NULL,
    "name" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL
);

-- CreateTable
CREATE TABLE "MicrosoftAccount" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "userId" TEXT NOT NULL,
    "microsoftUserId" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "displayName" TEXT,
    "encryptedRefreshToken" TEXT NOT NULL,
    "encryptedAccessToken" TEXT,
    "accessTokenExpiresAt" DATETIME,
    "graphSubscriptionId" TEXT,
    "graphSubscriptionExpiry" DATETIME,
    "subscriptionClientStateSecret" TEXT NOT NULL,
    "deltaLink" TEXT,
    "lastPollAt" DATETIME,
    "webhookFailureCount" INTEGER NOT NULL DEFAULT 0,
    "pollingEnabled" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "MicrosoftAccount_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "ProcessedMessage" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "microsoftAccountId" TEXT NOT NULL,
    "graphMessageId" TEXT NOT NULL,
    "source" TEXT NOT NULL DEFAULT 'unknown',
    "processedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "ProcessedMessage_microsoftAccountId_fkey" FOREIGN KEY ("microsoftAccountId") REFERENCES "MicrosoftAccount" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateIndex
CREATE UNIQUE INDEX "User_email_key" ON "User"("email");

-- CreateIndex
CREATE INDEX "MicrosoftAccount_userId_idx" ON "MicrosoftAccount"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "MicrosoftAccount_userId_microsoftUserId_key" ON "MicrosoftAccount"("userId", "microsoftUserId");

-- CreateIndex
CREATE INDEX "ProcessedMessage_microsoftAccountId_idx" ON "ProcessedMessage"("microsoftAccountId");

-- CreateIndex
CREATE UNIQUE INDEX "ProcessedMessage_microsoftAccountId_graphMessageId_key" ON "ProcessedMessage"("microsoftAccountId", "graphMessageId");
