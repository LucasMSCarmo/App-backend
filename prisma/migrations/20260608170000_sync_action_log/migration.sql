CREATE TABLE "SyncActionLog" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "actionType" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "SyncActionLog_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "SyncActionLog_userId_idx" ON "SyncActionLog"("userId");
CREATE INDEX "SyncActionLog_actionType_idx" ON "SyncActionLog"("actionType");
