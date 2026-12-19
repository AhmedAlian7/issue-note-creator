ALTER TABLE "Product" ADD COLUMN "defaultCustomerId" TEXT
  REFERENCES "Customer"("id") ON DELETE SET NULL ON UPDATE CASCADE;
CREATE INDEX "Product_defaultCustomerId_idx" ON "Product"("defaultCustomerId");
