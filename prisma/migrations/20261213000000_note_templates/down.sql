-- Back up English data and images before reverting to the Arabic-only schema.
DROP TABLE "ProductImage";
ALTER TABLE "Product" DROP COLUMN "catalog", DROP COLUMN "nameEn", DROP COLUMN "needsPicture";
ALTER TABLE "NoteLine" DROP COLUMN "recipientName";
ALTER TABLE "Customer" DROP COLUMN "defaultTemplate";
ALTER TABLE "IssueNote" DROP COLUMN "template";
DROP TYPE "NoteTemplate";
