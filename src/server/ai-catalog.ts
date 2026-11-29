import { defaults, thresholds } from "@/ai/contracts";
import { db, type Prisma } from "./db";

export async function loadAiContext(client: Prisma.TransactionClient = db) {
  const query = {
    where: { active: true },
    select: { id: true, nameAr: true, aliases: true },
  };
  const [products, customers, setting] = await Promise.all([
    client.product.findMany(query),
    client.customer.findMany(query),
    client.setting.findUnique({ where: { key: "voiceThresholds" } }),
  ]);
  return {
    catalog: { products, customers },
    limits: thresholds.parse(setting?.value ?? defaults),
  };
}
