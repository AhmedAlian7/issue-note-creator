import { db } from "../db";
import { previous, type Range } from "./period";
import { summarize } from "./aggregate";

export async function loadReport(range: Range, prior = previous(range)) {
  const rows = await db.issueNote.findMany({
    where: {
      date: { gte: new Date(prior.from), lte: new Date(range.to) },
      status: "CONFIRMED",
      OR: [{ successor: null }, { successor: { status: "DRAFT" } }],
    },
    orderBy: [{ date: "asc" }, { number: "asc" }],
    select: {
      id: true,
      number: true,
      date: true,
      status: true,
      customerId: true,
      successor: { select: { status: true } },
      lines: {
        orderBy: { position: "asc" },
        select: {
          productId: true,
          remarks: true,
          quantity: true,
        },
      },
    },
  });
  const customerIds = [...new Set(rows.map((row) => row.customerId))];
  const productIds = [
    ...new Set(rows.flatMap((row) => row.lines.map((line) => line.productId))),
  ];
  const [customers, products] = await Promise.all([
    db.customer.findMany({
      where: { id: { in: customerIds } },
      select: { id: true, nameAr: true },
    }),
    db.product.findMany({
      where: { OR: [{ id: { in: productIds } }, { active: true }] },
      select: { id: true, nameAr: true, active: true },
    }),
  ]);
  const customersById = new Map(
    customers.map((customer) => [customer.id, customer]),
  );
  const productsById = new Map(
    products.map((product) => [product.id, product]),
  );
  const notes = rows.map((row) => ({
    ...row,
    customer: customersById.get(row.customerId)!,
    lines: row.lines.map((line) => ({
      ...line,
      product: productsById.get(line.productId)!,
    })),
  }));
  const catalog = products.filter((product) => product.active);
  const report = summarize(range, notes, catalog),
    last = summarize(prior, notes, []);
  return {
    ...report,
    previous: { range: prior, units: last.units, total: last.total },
    delta: {
      units: report.units - last.units,
      total: report.total - last.total,
    },
  };
}
export type Report = Awaited<ReturnType<typeof loadReport>>;
