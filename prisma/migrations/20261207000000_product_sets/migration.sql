CREATE TYPE "ProductKind" AS ENUM ('PIECE', 'SET');

ALTER TABLE "Product" ADD COLUMN "kind" "ProductKind" NOT NULL DEFAULT 'PIECE';

CREATE TABLE "ProductComponent" (
    "setId" TEXT NOT NULL,
    "pieceId" TEXT NOT NULL,
    "quantity" INTEGER NOT NULL CHECK ("quantity" > 0),
    "position" INTEGER NOT NULL CHECK ("position" >= 0),
    CONSTRAINT "ProductComponent_pkey" PRIMARY KEY ("setId", "pieceId"),
    CONSTRAINT "ProductComponent_distinct_products" CHECK ("setId" <> "pieceId"),
    CONSTRAINT "ProductComponent_setId_fkey" FOREIGN KEY ("setId") REFERENCES "Product"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "ProductComponent_pieceId_fkey" FOREIGN KEY ("pieceId") REFERENCES "Product"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE UNIQUE INDEX "ProductComponent_setId_position_key" ON "ProductComponent"("setId", "position");
CREATE INDEX "ProductComponent_pieceId_idx" ON "ProductComponent"("pieceId");
