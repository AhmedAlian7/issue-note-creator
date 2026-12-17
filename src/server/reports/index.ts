import type { NoteTemplate } from "@/generated/prisma/enums";
import { db } from "../db";
import { previous, type Range } from "./period";
import { summarize } from "./aggregate";

function currentIssued(range: Range, template?: NoteTemplate) {
  return {
    template,
    date: { gte: new Date(range.from), lte: new Date(range.to) },
    status: "CONFIRMED" as const,
    OR: [{ successor: null }, { successor: { status: "DRAFT" as const } }],
  };
}

export function countIssued(range: Range, template?: NoteTemplate) {
  return db.issueNote.count({ where: currentIssued(range, template) });
}

export async function loadReportPeriods(
  range: Range,
  prior: Range,
  template?: NoteTemplate,
) {
  const rows = await db.issueNote.findMany({
    where: currentIssued({ from: prior.from, to: range.to }, template),
    orderBy: [{ date: "asc" }, { number: "asc" }],
    select: {
      id: true,
      template: true,
      number: true,
      date: true,
      status: true,
      customerId: true,
      successor: { select: { status: true } },
      lines: {
        orderBy: { position: "asc" },
        select: {
          productId: true,
          sourceSetId: true,
          printedMainName: true,
          printedPieceName: true,
          remarks: true,
          recipientName: true,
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
      where: {
        OR: [{ id: { in: productIds } }, { active: true }],
      },
      select: { id: true, displayName: true, active: true },
    }),
  ]);
  const customersById = new Map(
    customers.map((customer) => [customer.id, customer]),
  );
  const productsById = new Map(
    products.map((product) => [
      product.id,
      { id: product.id, nameAr: product.displayName },
    ]),
  );
  const notes = rows.map((row) => ({
    ...row,
    customer: customersById.get(row.customerId)!,
    lines: row.lines.map((line) => ({
      ...line,
      product: productsById.get(line.productId)!,
    })),
  }));
  const catalog = products
    .filter((product) => product.active)
    .map((p) => ({ id: p.id, nameAr: p.displayName }));
  const report = summarize(range, notes, catalog),
    last = summarize(prior, notes, []);
  return { report, last };
}

export async function loadReport(
  range: Range,
  prior = previous(range),
  template?: NoteTemplate,
) {
  const { report, last } = await loadReportPeriods(range, prior, template);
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
