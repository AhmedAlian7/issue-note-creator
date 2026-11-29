import { defaults, thresholds } from "@/ai/contracts";
import { db } from "./db";

export async function loadAiContext() {
  const query = {
    where: { active: true },
    select: { id: true, nameAr: true, aliases: true },
  };
  const [products, customers, setting] = await Promise.all([
    db.product.findMany(query),
    db.customer.findMany(query),
    db.setting.findUnique({ where: { key: "voiceThresholds" } }),
  ]);
  return {
    catalog: { products, customers },
    limits: thresholds.parse(setting?.value ?? defaults),
  };
}
