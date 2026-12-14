import type { NoteTemplate } from "@/generated/prisma/enums";
import { defaults, thresholds } from "@/ai/contracts";
import { db, type Prisma } from "./db";
import { componentSelect } from "./product-sets";

export async function loadAiContext(
  client: Prisma.TransactionClient = db,
  catalog: NoteTemplate = "ARABIC_STANDARD",
  website = false,
) {
  const query = {
    where: { active: true },
    select: { id: true, nameAr: true, aliases: true },
  };
  const [products, customers, setting] = await Promise.all([
    client.product.findMany({
      where: { catalog },
      select: {
        nameEn: true,
        ...query.select,
        kind: true,
        active: true,
        components: componentSelect,
      },
    }),
    client.customer.findMany({
      ...query,
      where: { active: true, defaultTemplate: website ? catalog : undefined },
    }),
    client.setting.findUnique({ where: { key: "voiceThresholds" } }),
  ]);
  return {
    catalog: {
      ...(catalog === "ENGLISH_PICTURE" ? { english: true } : {}),
      products: products
        .filter((p) => p.active)
        .map(({ id, nameAr, aliases, nameEn, kind, components }) => ({
          id,
          nameAr,
          ...(catalog === "ENGLISH_PICTURE"
            ? {
                kind,
                ...(kind === "SET" ? { components } : {}),
                nameEn,
                aliases: [...new Set([nameAr, ...aliases])],
              }
            : { aliases: nameEn ? [...aliases, nameEn] : aliases }),
        })),
      customers,
    },
    sets: new Map(
      products
        .filter((p) => p.kind === "SET")
        .map((p) => [p.id, p.active ? p.components : []]),
    ),
    limits: thresholds.parse(setting?.value ?? defaults),
  };
}
