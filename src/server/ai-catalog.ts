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
    select: { id: true, nameAr: true, aliases: true, defaultTemplate: true },
  };
  const [products, customers, setting] = await Promise.all([
    client.product.findMany({
      select: {
        displayName: true,
        defaultCustomerId: true,
        singleLineSet: true,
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
  const defaultsByProduct = new Map(
    products.filter((p) => p.active).map((p) => [p.id, p.defaultCustomerId]),
  );
  return {
    defaultCustomerFor(
      lines: {
        productId: string | null;
        sourceSetId?: string;
        level: string;
      }[],
    ) {
      for (const line of lines) {
        if (line.level !== "GREEN" || !line.productId) continue;
        const id = defaultsByProduct.get(line.sourceSetId ?? line.productId);
        const customer = id && customers.find((c) => c.id === id);
        if (customer) return customer;
      }
    },
    catalog: {
      ...(catalog === "ENGLISH_PICTURE" ? { english: true } : {}),
      products: products
        .filter((p) => p.active)
        .map(
          ({ id, displayName, aliases, kind, components, singleLineSet }) => ({
            id,
            nameAr: displayName,
            aliases,
            kind,
            ...(kind === "SET"
              ? { components: reviewComponents(components), singleLineSet }
              : {}),
          }),
        ),
      customers: customers.map(({ id, nameAr, aliases }) => ({
        id,
        nameAr,
        aliases,
      })),
    },
    sets: new Map(
      products
        .filter((p) => p.kind === "SET" && !p.singleLineSet)
        .map((p) => [p.id, p.active ? reviewComponents(p.components) : []]),
    ),
    limits: thresholds.parse(setting?.value ?? defaults),
  };
}
