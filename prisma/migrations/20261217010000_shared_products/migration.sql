BEGIN;
-- Preserve every ID, original spoken name, and issued document.
ALTER TABLE "Product" ADD COLUMN "registeredById" TEXT,
  ADD COLUMN "registeredAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP;
ALTER TABLE "NoteLine" DISABLE TRIGGER protect_line;
UPDATE "NoteLine" AS line SET "printedMainName" = p."nameAr"
FROM "Product" p, "IssueNote" n
WHERE line."productId" = p.id AND line."noteId" = n.id AND n.status <> 'DRAFT'
  AND n.template = 'ARABIC_STANDARD' AND line."printedMainName" IS NULL;
ALTER TABLE "NoteLine" ENABLE TRIGGER protect_line;
UPDATE "Product" SET
  aliases = CASE WHEN "nameAr" = ANY(aliases) THEN aliases ELSE array_append(aliases, "nameAr") END,
  "nameAr" = btrim("nameEn")
WHERE nullif(btrim("nameEn"), '') IS NOT NULL AND btrim("nameEn") <> "nameAr";
ALTER TABLE "Product" DROP COLUMN catalog, DROP COLUMN "nameEn", DROP COLUMN "needsPicture";
ALTER TABLE "Product" RENAME COLUMN "nameAr" TO "displayName";
-- Flag duplicate names for human review. Never consolidate references implicitly.
WITH names AS (
  SELECT id, lower(btrim(label)) AS key FROM "Product",
    unnest(array_append(aliases, "displayName")) AS label WHERE active
), conflicts AS (SELECT key FROM names WHERE key <> '' GROUP BY key HAVING count(DISTINCT id)>1)
UPDATE "Product" SET "needsReview"=true WHERE id IN
  (SELECT id FROM names JOIN conflicts USING (key));
COMMIT;
