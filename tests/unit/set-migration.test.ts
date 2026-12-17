import { it, expect } from "vitest";
import { readFile } from "node:fs/promises";
import { db } from "@/server/db";

it("backfills only issued English lines and reverses without altering products or the issued-line lock", async () => {
  const dir = "prisma/migrations/20261214000000_picture_set_origin/";
  await db.$transaction(async (tx) => {
    await tx.$executeRawUnsafe("CREATE SCHEMA set_migration");
    await tx.$executeRawUnsafe("SET LOCAL search_path TO set_migration");
    for (const table of ["Product", "IssueNote", "NoteLine"]) {
      await tx.$executeRawUnsafe(
        `CREATE TABLE "${table}" (LIKE public."${table}" INCLUDING DEFAULTS INCLUDING INDEXES)`,
      );
    }
    await tx.$executeRawUnsafe(
      'ALTER TABLE "Product" RENAME COLUMN "displayName" TO "nameAr"',
    );
    await tx.$executeRawUnsafe(
      'ALTER TABLE "Product" ADD COLUMN "nameEn" TEXT, ADD COLUMN catalog TEXT, ADD COLUMN "needsPicture" BOOLEAN DEFAULT false, DROP COLUMN "registeredById", DROP COLUMN "registeredAt"',
    );
    const down = await readFile(dir + "down.sql", "utf8");
    await tx.$executeRawUnsafe(down);
    await tx.$executeRaw`INSERT INTO "Product"(id,"nameAr","nameEn",catalog) VALUES ('p','كرسي','Chair','ENGLISH_PICTURE'),('a','كرسي',NULL,'ARABIC_STANDARD')`;
    await tx.$executeRaw`INSERT INTO "IssueNote"(id,date,"customerId","createdById","updatedAt",template,status,number) VALUES ('e',CURRENT_DATE,'c','u',now(),'ENGLISH_PICTURE','CONFIRMED',1),('a',CURRENT_DATE,'c','u',now(),'ARABIC_STANDARD','CONFIRMED',2),('d',CURRENT_DATE,'c','u',now(),'ENGLISH_PICTURE','DRAFT',NULL)`;
    await tx.$executeRaw`INSERT INTO "NoteLine"(id,"noteId","productId",quantity,position) VALUES ('1','e','p',1,0),('2','a','a',1,0),('3','d','p',1,0)`;
    await tx.$executeRawUnsafe(
      'CREATE TRIGGER protect_line BEFORE UPDATE ON "NoteLine" FOR EACH ROW EXECUTE FUNCTION public.protect_issued_line()',
    );
    const migration = await readFile(dir + "migration.sql", "utf8");
    for (const sql of migration.split(";").map((s) => s.trim())) {
      if (sql && sql !== "BEGIN" && sql !== "COMMIT")
        await tx.$executeRawUnsafe(sql);
    }
    expect(
      await tx.$queryRaw`SELECT "printedMainName","printedPieceName" FROM "NoteLine" ORDER BY id`,
    ).toEqual(
      ["Chair", null, null].map((printedMainName) => ({
        printedMainName,
        printedPieceName: null,
      })),
    );
    expect(
      await tx.$queryRaw`SELECT tgenabled::text AS enabled FROM pg_trigger WHERE tgrelid='"NoteLine"'::regclass AND tgname='protect_line'`,
    ).toEqual([{ enabled: "O" }]);
    await tx.$executeRawUnsafe(down);
    expect(
      await tx.$queryRaw`SELECT "productId" FROM "NoteLine" ORDER BY id`,
    ).toEqual(["p", "a", "p"].map((productId) => ({ productId })));
    const shared = await readFile(
      "prisma/migrations/20261217010000_shared_products/migration.sql",
      "utf8",
    );
    for (const script of [migration, shared]) {
      for (const sql of script.split(";").map((s) => s.trim())) {
        if (sql && sql !== "BEGIN" && sql !== "COMMIT")
          await tx.$executeRawUnsafe(sql);
      }
    }
    expect(
      await tx.$queryRaw`SELECT "printedMainName" FROM "NoteLine" ORDER BY id`,
    ).toEqual(
      ["Chair", "كرسي", null].map((printedMainName) => ({ printedMainName })),
    );
    expect(
      await tx.$queryRaw`SELECT "displayName", "needsReview" FROM "Product" ORDER BY id`,
    ).toEqual(
      ["كرسي", "Chair"].map((displayName) => ({
        displayName,
        needsReview: true,
      })),
    );
    await tx.$executeRawUnsafe("DROP SCHEMA set_migration CASCADE");
  });
});
