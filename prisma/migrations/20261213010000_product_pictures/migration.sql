ALTER TABLE "Product" ADD COLUMN "pictureFileName" TEXT;
ALTER TABLE "ProductImage" ADD COLUMN "hasAlpha" BOOLEAN NOT NULL DEFAULT false;
CREATE UNIQUE INDEX "ProductImage_cloudinaryPublicId_key" ON "ProductImage"("cloudinaryPublicId");
CREATE TABLE "ImageUpload" (
  "id" TEXT PRIMARY KEY,
  "actorId" TEXT NOT NULL,
  "productId" TEXT NOT NULL,
  "publicId" TEXT NOT NULL,
  "bytes" INTEGER NOT NULL,
  "mime" TEXT NOT NULL,
  "replaceId" TEXT,
  "consumed" BOOLEAN NOT NULL DEFAULT false,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE UNIQUE INDEX "ImageUpload_publicId_key" ON "ImageUpload"("publicId");
CREATE INDEX "ImageUpload_actorId_createdAt_idx" ON "ImageUpload"("actorId","createdAt");
