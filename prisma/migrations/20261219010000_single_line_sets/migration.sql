ALTER TABLE "Product" ADD COLUMN "singleLineSet" BOOLEAN NOT NULL DEFAULT false,
  ADD CONSTRAINT "Product_singleLineSet_kind" CHECK (NOT "singleLineSet" OR kind = 'SET');
