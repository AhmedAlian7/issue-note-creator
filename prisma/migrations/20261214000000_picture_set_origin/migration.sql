BEGIN;
ALTER TABLE "NoteLine"
  ADD COLUMN "sourceSetId" TEXT REFERENCES "Product"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  ADD COLUMN "setGroupId" UUID,
  ADD COLUMN "printedMainName" TEXT,
  ADD COLUMN "printedPieceName" TEXT,
  ADD CONSTRAINT "NoteLine_group_origin" CHECK (("sourceSetId" IS NULL) = ("setGroupId" IS NULL));
CREATE INDEX "NoteLine_sourceSetId_idx" ON "NoteLine" ("sourceSetId");

-- The ALTER holds an exclusive lock through commit. Only backfill the new
-- snapshot field, restoring the issued-line guard before releasing the lock.
ALTER TABLE "NoteLine" DISABLE TRIGGER protect_line;
UPDATE "NoteLine" l SET "printedMainName" = p."nameEn"
FROM "IssueNote" n, "Product" p
WHERE n.id = l."noteId" AND n.template = 'ENGLISH_PICTURE'
  AND n.status <> 'DRAFT' AND p.id = l."productId";
ALTER TABLE "NoteLine" ENABLE TRIGGER protect_line;
COMMIT;
