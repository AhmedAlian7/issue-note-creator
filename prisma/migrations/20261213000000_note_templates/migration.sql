CREATE TYPE "NoteTemplate" AS ENUM ('ARABIC_STANDARD', 'ENGLISH_PICTURE');

ALTER TABLE "IssueNote" ADD COLUMN "template" "NoteTemplate" NOT NULL DEFAULT 'ARABIC_STANDARD';
ALTER TABLE "Customer" ADD COLUMN "defaultTemplate" "NoteTemplate" NOT NULL DEFAULT 'ARABIC_STANDARD';
ALTER TABLE "NoteLine" ADD COLUMN "recipientName" TEXT;
ALTER TABLE "Product"
  ADD COLUMN "catalog" "NoteTemplate" NOT NULL DEFAULT 'ARABIC_STANDARD',
  ADD COLUMN "nameEn" TEXT,
  ADD COLUMN "needsPicture" BOOLEAN NOT NULL DEFAULT false,
  ADD CONSTRAINT "Product_english_name" CHECK (
    "catalog" <> 'ENGLISH_PICTURE' OR ("nameEn" IS NOT NULL AND "nameEn" ~ '[^[:space:]]')
  );
CREATE INDEX "Product_catalog_idx" ON "Product"("catalog");

CREATE TABLE "ProductImage" (
  "id" TEXT PRIMARY KEY,
  "productId" TEXT NOT NULL REFERENCES "Product"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "cloudinaryPublicId" TEXT NOT NULL,
  "version" INTEGER NOT NULL,
  "width" INTEGER NOT NULL,
  "height" INTEGER NOT NULL,
  "position" INTEGER NOT NULL CHECK ("position" BETWEEN 1 AND 3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE UNIQUE INDEX "ProductImage_productId_position_key" ON "ProductImage"("productId", "position");
