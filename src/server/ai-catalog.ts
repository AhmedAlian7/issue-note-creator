import { defaults, thresholds } from "@/ai/contracts";
import { db, type Prisma } from "./db";
import { componentSelect } from "./product-sets";

export async function loadAiContext(client: Prisma.TransactionClient = db) {
  const query = {
    where: { active: true },
    select: { id: true, nameAr: true, aliases: true },
  };
  const [products, customers, setting] = await Promise.all([
    client.product.findMany({
      select: {
        ...query.select,
        kind: true,
        active: true,
        components: componentSelect,
      },
    }),
    client.customer.findMany(query),
    client.setting.findUnique({ where: { key: "voiceThresholds" } }),
  ]);
  return {
    catalog: {
      products: products
        .filter((p) => p.active)
        .map(({ id, nameAr, aliases }) => ({ id, nameAr, aliases })),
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
