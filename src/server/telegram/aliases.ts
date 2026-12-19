import { audit } from "../audit";
import { db } from "../db";
import { authorize, type Actor } from "../permissions";

type LearnedAlias = {
  productId: string;
  product: string;
  alias: string;
  learnedAt: Date;
  learnedBy: string | null;
};

export async function recentLearnedAliases(actor: Actor) {
  authorize(actor, "telegram.manage");
  return db.$queryRaw<LearnedAlias[]>`
    SELECT * FROM (
      SELECT DISTINCT ON (p.id, learned.alias)
        p.id AS "productId", p."displayName" AS product, learned.alias,
        a."createdAt" AS "learnedAt", u.name AS "learnedBy"
      FROM "AuditLog" a
      JOIN "Product" p ON p.id = a."entityId"
      LEFT JOIN "User" u ON u.id = a."userId"
      CROSS JOIN LATERAL jsonb_array_elements_text(a."after"->'aliases') AS learned(alias)
      WHERE a.action = 'voice.alias' AND a.entity = 'Product'
        AND NOT (a."before"->'aliases' ? learned.alias)
        AND learned.alias = ANY(p.aliases)
      ORDER BY p.id, learned.alias, a."createdAt" DESC
    ) current_aliases
    ORDER BY "learnedAt" DESC, "productId", alias
    LIMIT 50
  `;
}

export async function removeLearnedAlias(
  actor: Actor,
  productId: string,
  alias: string,
) {
  authorize(actor, "telegram.manage");
  await db.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT id FROM "Product" WHERE id = ${productId} FOR UPDATE`;
    const product = await tx.product.findUnique({ where: { id: productId } });
    if (!product?.aliases.includes(alias)) return;
    const learned = await tx.auditLog.findFirst({
      where: {
        action: "voice.alias",
        entity: "Product",
        entityId: productId,
        after: { path: ["aliases"], array_contains: [alias] },
        NOT: { before: { path: ["aliases"], array_contains: [alias] } },
      },
      select: { id: true },
    });
    if (!learned) return;
    const aliases = product.aliases.filter((value) => value !== alias);
    await tx.product.update({ where: { id: productId }, data: { aliases } });
    await audit(
      tx,
      actor.id,
      "voice.alias.remove",
      "Product",
      productId,
      { aliases: product.aliases },
      { aliases },
    );
  });
}
