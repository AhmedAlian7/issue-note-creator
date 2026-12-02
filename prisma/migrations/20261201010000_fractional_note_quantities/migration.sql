ALTER TABLE "NoteLine"
  ALTER COLUMN "quantity" TYPE DOUBLE PRECISION,
  ADD CONSTRAINT "NoteLine_quantity_max_check" CHECK ("quantity" <= 2147483647);
