import "dotenv/config";
import { readFile } from "node:fs/promises";
import { z } from "zod";
import { normalize } from "../src/ai/matching";
import { id, productInput } from "../src/lib/inputs";
import { changeCatalog } from "../src/server/catalog";
import { db } from "../src/server/db";
import { lockProductCatalogue } from "../src/server/product-sets";

const mapping = z
  .array(
    z.strictObject({
      fields: productInput.safeExtend({
        components: productInput.shape.components.unwrap(),
      }),
      legacyProductIds: z.array(id).default([]),
    }),
  )
  .min(1);
const [file, username, mode] = process.argv.slice(2);
const rollback = new Error("Dry run");

try {
  if (!file) {
    console.log(
      JSON.stringify(
        await db.product.findMany({
          where: { catalog: "ARABIC_STANDARD" },
          orderBy: [{ nameAr: "asc" }, { id: "asc" }],
          include: { components: { orderBy: { position: "asc" } } },
        }),
        null,
        2,
      ),
    );
  } else {
    if (!username || (mode && mode !== "--apply") || process.argv.length > 5)
      throw new Error(
        "Usage: pnpm db:backfill-product-sets <mapping.json> <owner-username> [--apply]",
      );
    const entries = mapping.parse(JSON.parse(await readFile(file, "utf8")));
    const results: { name: string; action: string; retired: string[] }[] = [];
    await db
      .$transaction(
        async (tx) => {
          await lockProductCatalogue(tx);
          const owner = await tx.user.findFirstOrThrow({
            where: { username, active: true, role: "OWNER" },
            select: { id: true, role: true },
          });
          for (const { fields, legacyProductIds } of entries) {
            const catalog = fields.catalog ?? "ARABIC_STANDARD";
            const names = new Set(
              [fields.nameAr, ...fields.aliases].map(normalize),
            );
            const retired: string[] = [];
            for (const legacyId of new Set(legacyProductIds)) {
              const product = await tx.product.findUniqueOrThrow({
                where: { id: legacyId, catalog },
              });
              if (
                product.kind !== "PIECE" ||
                ![product.nameAr, ...product.aliases].some((name) =>
                  names.has(normalize(name)),
                )
              )
                throw new Error(
                  `Legacy entry does not match ${fields.nameAr}: ${legacyId}`,
                );
              if (!product.active) continue;
              const draft = await tx.noteLine.findFirst({
                where: { productId: legacyId, note: { status: "DRAFT" } },
                select: { noteId: true },
              });
              if (draft)
                throw new Error(
                  `Finish or revise draft ${draft.noteId} before retiring ${legacyId}`,
                );
              await changeCatalog(
                owner,
                {
                  kind: "state",
                  entity: "product",
                  id: legacyId,
                  operation: "archive",
                },
                { transaction: tx },
              );
              retired.push(legacyId);
            }

            const existing = await tx.product.findFirst({
              where: {
                catalog,
                kind: "SET",
                active: true,
                nameAr: fields.nameAr,
              },
              include: {
                components: {
                  orderBy: { position: "asc" },
                  select: { pieceId: true, quantity: true },
                },
              },
            });
            if (existing) {
              const composition = ({
                pieceId,
                quantity,
              }: (typeof fields.components)[number]) => [pieceId, quantity];
              if (
                existing.category !== fields.category ||
                JSON.stringify(existing.aliases) !==
                  JSON.stringify(fields.aliases) ||
                JSON.stringify(existing.components.map(composition)) !==
                  JSON.stringify(fields.components.map(composition))
              )
                throw new Error(
                  `Set already exists with different details: ${fields.nameAr}`,
                );
            } else {
              await changeCatalog(
                owner,
                { kind: "product", fields },
                { transaction: tx },
              );
            }
            results.push({
              name: fields.nameAr,
              action: existing ? "existing" : "create",
              retired,
            });
          }
          if (mode !== "--apply") throw rollback;
        },
        { timeout: 60_000 },
      )
      .catch((error) => {
        if (error !== rollback) throw error;
      });
    console.log(
      JSON.stringify({ dryRun: mode !== "--apply", results }, null, 2),
    );
  }
} finally {
  await db.$disconnect();
}
