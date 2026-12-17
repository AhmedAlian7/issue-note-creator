import type { NoteTemplate } from "@/generated/prisma/enums";
import { defaults, thresholds } from "@/ai/contracts";
import { db, type Prisma } from "./db";
import { componentSelect, reviewComponents } from "./product-sets";

export async function loadAiContext(
  client: Prisma.TransactionClient = db,
  catalog: NoteTemplate = "ARABIC_STANDARD",
) {
  const query = {
    where: { active: true },
    select: { id: true, nameAr: true, aliases: true },
  };
  const [products, customers, setting] = await Promise.all([
    client.product.findMany({
      select: {
        displayName: true,
        id: true,
        aliases: true,
        kind: true,
        active: true,
        components: componentSelect,
      },
    }),
    client.customer.findMany({
      ...query,
    }),
    client.setting.findUnique({ where: { key: "voiceThresholds" } }),
  ]);
  return {
    catalog: {
      ...(catalog === "ENGLISH_PICTURE" ? { english: true } : {}),
      products: products
        .filter((p) => p.active)
        .map(({ id, displayName, aliases, kind, components }) => ({
          id,
          nameAr: displayName,
          aliases,
          kind,
          ...(kind === "SET"
            ? { components: reviewComponents(components) }
            : {}),
        })),
      customers,
    },
    sets: new Map(
      products
        .filter((p) => p.kind === "SET")
        .map((p) => [p.id, p.active ? reviewComponents(p.components) : []]),
    ),
    limits: thresholds.parse(setting?.value ?? defaults),
  };
}
