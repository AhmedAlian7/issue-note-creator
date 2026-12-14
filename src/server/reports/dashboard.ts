import type { NoteTemplate } from "@/generated/prisma/enums";
import { db } from "../db";
import { loadReportPeriods } from "./index";
import { dashboardComparison, type Range } from "./period";
import type { summarize } from "./aggregate";
import type { Prisma } from "@/generated/prisma/client";

type Summary = ReturnType<typeof summarize>;
type Rank = {
  id: string;
  name: string;
  units: number;
  notes: number;
  prior: number;
  template?: NoteTemplate;
  related: Map<string, number>;
};
export function dashboardRanks(report: Summary, last: Summary) {
  const customers = new Map<string, Rank>(),
    products = new Map<string, Rank>();
  function entry(map: Map<string, Rank>, id: string, name: string) {
    let row = map.get(id);
    if (!row) {
      row = { id, name, units: 0, notes: 0, prior: 0, related: new Map() };
      map.set(id, row);
    }
    return row;
  }
  for (const [period, current] of [
    [last, false],
    [report, true],
  ] as const) {
    for (const note of period.notes) {
      const customer = entry(customers, note.customerId, note.customer);
      if (current) {
        customer.notes++;
        customer.units += note.units;
      } else customer.prior += note.units;
      const seen = new Set<string>();
      for (const line of note.lines) {
        const product = entry(products, line.productId, line.name);
        product.template = note.template;
        if (!current) {
          product.prior += line.quantity;
          continue;
        }
        product.units += line.quantity;
        if (!seen.has(product.id)) product.notes++;
        seen.add(product.id);
        product.related.set(customer.id, 1);
        customer.related.set(
          product.id,
          (customer.related.get(product.id) ?? 0) + line.quantity,
        );
      }
    }
  }
  function ranked(map: Map<string, Rank>) {
    return Array.from(map.values(), (row) => {
      const leading =
        map === customers
          ? [...row.related].sort((a, b) => b[1] - a[1])[0]
          : undefined;
      return {
        id: row.id,
        template: row.template,
        name: row.name,
        units: row.units,
        notes: row.notes,
        change: row.units - row.prior,
        prior: row.prior,
        customers: row.related.size,
        leading: leading && products.get(leading[0])?.name,
      };
    }).sort((a, b) => b.units - a.units || a.name.localeCompare(b.name, "ar"));
  }
  return { customers: ranked(customers), products: ranked(products) };
}
export type DashboardRank = ReturnType<
  typeof dashboardRanks
>["products"][number];

export async function loadDashboard(
  range: Range,
  weekly: boolean,
  template?: NoteTemplate,
) {
  const prior = dashboardComparison(range, weekly);
  const date = { gte: new Date(range.from), lte: new Date(range.to) };
  async function queue(where: Prisma.IssueNoteWhereInput, oldest = false) {
    where = { ...where, template };
    const [count, rows] = await Promise.all([
      db.issueNote.count({ where }),
      db.issueNote.findMany({
        where,
        orderBy: [{ createdAt: oldest ? "asc" : "desc" }, { id: "asc" }],
        take: 3,
        select: {
          id: true,
          number: true,
          createdAt: true,
          version: true,
          voidReason: true,
          customer: { select: { nameAr: true } },
        },
      }),
    ]);
    return { count, rows };
  }
  const [{ report, last }, drafts, voids, amendments, ledger] =
    await Promise.all([
      loadReportPeriods(range, prior, template),
      queue({ status: "DRAFT" }, true),
      queue({ status: "VOIDED", date }),
      queue({
        status: "CONFIRMED",
        version: { gt: 1 },
        date,
        OR: [{ successor: null }, { successor: { status: "DRAFT" } }],
      }),
      db.issueNote.findMany({
        where: { date, template },
        take: 10,
        orderBy: [{ updatedAt: "desc" }, { id: "desc" }],
        select: {
          id: true,
          number: true,
          status: true,
          date: true,
          template: true,
          source: true,
          version: true,
          creator: { select: { name: true } },
          lines: { select: { quantity: true } },
          customer: { select: { nameAr: true } },
          successor: { select: { status: true } },
          pdfPath: true,
          pdf: { select: { byteSize: true } },
        },
      }),
    ]);
  return {
    report,
    last,
    ...dashboardRanks(report, last),
    drafts,
    voids,
    amendments,
    ledger,
  };
}
