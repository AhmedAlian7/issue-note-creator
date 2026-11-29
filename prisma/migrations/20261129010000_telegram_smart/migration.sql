-- Add message kind for quality analytics.
ALTER TABLE "TelegramUpdateLog" ADD COLUMN "kind" TEXT NOT NULL DEFAULT 'unknown';

-- CreateTable
CREATE TABLE "TelegramDraftLog" (
    "id" TEXT NOT NULL,
    "chatId" BIGINT NOT NULL,
    "userId" TEXT NOT NULL,
    "startedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'OPEN',
    "questionCount" INTEGER NOT NULL DEFAULT 0,
    "questions" JSONB NOT NULL DEFAULT '[]',
    "confirmedNoteId" TEXT,

    CONSTRAINT "TelegramDraftLog_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "TelegramUpdateLog_receivedAt_kind_idx" ON "TelegramUpdateLog"("receivedAt", "kind");

-- CreateIndex
CREATE INDEX "TelegramDraftLog_startedAt_idx" ON "TelegramDraftLog"("startedAt");

-- CreateIndex
CREATE INDEX "TelegramDraftLog_status_startedAt_idx" ON "TelegramDraftLog"("status", "startedAt");

-- CreateIndex
CREATE INDEX "TelegramDraftLog_userId_startedAt_idx" ON "TelegramDraftLog"("userId", "startedAt");

CREATE INDEX "AuditLog_action_entity_createdAt_idx" ON "AuditLog"("action", "entity", "createdAt");
