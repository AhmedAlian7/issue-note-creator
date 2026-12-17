import { db } from "./db";
import { authorize, type Actor } from "./permissions";
export function listUsers(actor: Actor, q?: string) {
  authorize(actor, "user.manage");
  return db.user.findMany({
    where: {
      role: actor.role === "ADMIN" ? { not: "OWNER" } : undefined,
      OR: q
        ? [{ name: { contains: q } }, { username: { contains: q } }]
        : undefined,
    },
    orderBy: { name: "asc" },
    select: { id: true, name: true, username: true, role: true, active: true },
  });
}
export async function listCatalog(
  actor: Actor,
  entity: "user" | "product" | "customer",
  q: string,
) {
  if (entity === "user") return listUsers(actor, q);
  authorize(actor, entity === "product" ? "product.manage" : "customer.manage");
  const rows =
    entity === "product"
      ? await db.product.findMany({
          orderBy: { displayName: "asc" },
          include: {
            images: { orderBy: { position: "asc" } },
            components: { orderBy: { position: "asc" } },
          },
        })
      : await db.customer.findMany({ orderBy: { nameAr: "asc" } });
  return filterCatalog<(typeof rows)[number]>(rows, q);
}
export function filterCatalog<
  T extends { nameAr?: string; displayName?: string; aliases: string[] },
>(rows: T[], q: string) {
  if (!q) return rows;
  const term = q.toLocaleLowerCase();
  return rows.filter((row) =>
    [row.displayName ?? row.nameAr ?? "", ...row.aliases].some((value) =>
      value.toLocaleLowerCase().includes(term),
    ),
  );
}
