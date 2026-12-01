ALTER TABLE "TelegramDraftLog"
ADD COLUMN "originalMessage" TEXT,
ADD COLUMN "firstGuess" JSONB,
ADD COLUMN "finalResult" JSONB,
ADD COLUMN "changed" BOOLEAN NOT NULL DEFAULT false;
