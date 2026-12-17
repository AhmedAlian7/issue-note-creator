import { normalize } from "@/ai/matching";
import type { Prisma } from "./db";

export class ProductSetConflict extends Error {}

export const componentSelect = {
  orderBy: { position: "asc" },
  select: {
    quantity: true,
    piece: { select: { id: true, displayName: true, active: true } },
  },
} satisfies Prisma.Product$componentsArgs;

export function lockProductCatalogue(tx: Prisma.TransactionClient) {
  return tx.$executeRaw`SELECT pg_advisory_xact_lock(7152026)`;
}

export async function checkSetNames(
  tx: Prisma.TransactionClient,
  row: { id?: string; kind: "SET" | "PIECE" },
  names: string[],
) {
  const normalized = new Set(names.map(normalize).filter(Boolean));
  const products = await tx.product.findMany({
    where: {
      active: true,
      id: row.id ? { not: row.id } : undefined,
      kind: row.kind === "PIECE" ? "SET" : undefined,
    },
    select: { displayName: true, aliases: true },
  });
  if (
    products.some((p) =>
      [p.displayName, ...p.aliases].some((name) =>
        normalized.has(normalize(name)),
      ),
    )
  )
    throw new ProductSetConflict();
}

export function reviewComponents(
  rows: {
    quantity: number;
    piece: { id: string; active: boolean; displayName: string };
  }[],
) {
  return rows.map(({ quantity, piece }) => ({
    quantity,
    piece: { id: piece.id, active: piece.active, nameAr: piece.displayName },
  }));
}
