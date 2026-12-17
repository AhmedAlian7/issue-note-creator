import { it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { db } from "@/server/db";
import { products, customers } from "../../prisma/arabic-seed";

it("backfills a copy of the Arabic seed and reverses without changing its lines", async () => {
  const folder = "prisma/migrations/20261213000000_note_templates/";
  await db.$transaction(async (tx) => {
    await tx.$executeRawUnsafe("CREATE SCHEMA template_migration");
    await tx.$executeRawUnsafe("SET LOCAL search_path TO template_migration");
    // Clone the existing columns and defaults without touching the public tables.
    for (const [table, columns] of Object.entries({
      Product: [] as string[],
      Customer: ["defaultTemplate"],
      IssueNote: ["template"],
      NoteLine: ["recipientName"],
    })) {
      await tx.$executeRawUnsafe(
        `CREATE TABLE "${table}" (LIKE public."${table}" INCLUDING DEFAULTS INCLUDING INDEXES)`,
      );
      for (const col of columns)
        await tx.$executeRawUnsafe(
          `ALTER TABLE "${table}" DROP COLUMN "${col}"`,
        );
    }
    await tx.$executeRawUnsafe(
      'ALTER TABLE "Product" RENAME COLUMN "displayName" TO "nameAr"',
    );
    for (const product of products)
      await tx.$executeRaw`INSERT INTO "Product"(id,"nameAr") VALUES (${product},${product})`;
    for (const customer of customers)
      await tx.$executeRaw`INSERT INTO "Customer"(id,"nameAr") VALUES (${customer},${customer})`;
    await tx.$executeRaw`INSERT INTO "IssueNote"(id,date,"customerId","createdById","updatedAt") VALUES ('note',CURRENT_DATE,${customers[0]},'keeper',now())`;
    await tx.$executeRaw`INSERT INTO "NoteLine"(id,"noteId","productId",quantity,position) VALUES ('line','note',${products[0]},2,0)`;
    async function apply(file: string) {
      for (const sql of readFileSync(folder + file, "utf8").split(";"))
        if (sql.trim()) await tx.$executeRawUnsafe(sql);
    }
    await apply("migration.sql");
    expect(
      await tx.$queryRaw`SELECT catalog::text, "defaultTemplate"::text, template::text, "recipientName","needsPicture" FROM "Product","Customer","IssueNote","NoteLine"`,
    ).toEqual(
      products.map(() => ({
        catalog: "ARABIC_STANDARD",
        defaultTemplate: "ARABIC_STANDARD",
        template: "ARABIC_STANDARD",
        recipientName: null,
        needsPicture: false,
      })),
    );
    await apply("down.sql");
    expect(
      await tx.$queryRaw`SELECT "productId",quantity::float8 FROM "NoteLine"`,
    ).toEqual([{ productId: products[0], quantity: 2 }]);
    await apply("migration.sql");
    await tx.$executeRawUnsafe("DROP SCHEMA template_migration CASCADE");
  });
});
