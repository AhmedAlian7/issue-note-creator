import type { NoteTemplate } from "@/generated/prisma/enums";
import { daysIn, shift, type Range } from "./period";
type Item = { id: string; nameAr: string; nameEn?: string | null };
export type ReportNote = {
  id: string;
  template?: NoteTemplate;
  number: number | null;
  date: Date;
  customer: Item;
  status: string;
  successor: { status: string } | null;
  lines: {
    product: Item;
    sourceSetId?: string | null;
    printedMainName?: string | null;
    printedPieceName?: string | null;
    recipientName?: string | null;
    quantity: number;
    remarks: string | null;
  }[];
};
export type Bucket = { name: string; notes: number; units: number };
export function summarize(range: Range, rows: ReportNote[], catalog: Item[]) {
  const products = new Map<string, Bucket>(),
    customers = new Map<string, Bucket>(),
    remarks = new Map<string, Bucket>(),
    days = new Map<string, Bucket>();
  function bucket(map: Map<string, Bucket>, key: string, name: string) {
    let b = map.get(key);
    if (!b) {
      b = { name, notes: 0, units: 0 };
      map.set(key, b);
    }
    return b;
  }
  const usedSets = new Set(
    rows.flatMap((n) => n.lines.map((l) => l.sourceSetId)),
  );
  for (const p of catalog)
    if (!usedSets.has(p.id)) bucket(products, p.id, p.nameEn ?? p.nameAr);
  const split = new Map<
    string,
    Record<NoteTemplate, { notes: number; units: number }>
  >();
  for (let i = 0; i < daysIn(range); i++) {
    const d = shift(range.from, i);
    bucket(days, d, d);
    split.set(d, {
      ARABIC_STANDARD: { notes: 0, units: 0 },
      ENGLISH_PICTURE: { notes: 0, units: 0 },
    });
  }
  const byTemplate = {
    ARABIC_STANDARD: {
      notes: 0,
      units: 0,
      products: new Map<string, Bucket>(),
    },
    ENGLISH_PICTURE: {
      notes: 0,
      units: 0,
      products: new Map<string, Bucket>(),
    },
  };
  let units = 0;
  const notes = rows
    .filter(
      (n) =>
        n.status === "CONFIRMED" &&
        (!n.successor || n.successor.status === "DRAFT") &&
        days.has(n.date.toISOString().slice(0, 10)),
    )
    .map((n) => {
      const day = n.date.toISOString().slice(0, 10),
        daily = days.get(day)!,
        customer = bucket(customers, n.customer.id, n.customer.nameAr);
      const template = n.template ?? "ARABIC_STANDARD";
      const catalogTotals = byTemplate[template];
      daily.notes++;
      customer.notes++;
      let count = 0;
      const touched = new Set<Bucket>();
      for (const line of n.lines) {
        count += line.quantity;
        const labelName =
          template === "ENGLISH_PICTURE"
            ? (line.printedMainName ??
              line.product.nameEn ??
              line.product.nameAr)
            : line.product.nameAr;
        const groups = [
          bucket(products, line.sourceSetId ?? line.product.id, labelName),
          bucket(
            catalogTotals.products,
            line.sourceSetId ?? line.product.id,
            labelName,
          ),
        ];
        const label = line.remarks?.trim() ?? "";
        groups.push(bucket(remarks, label, label));
        for (const group of groups) {
          group.units += line.quantity;
          touched.add(group);
        }
      }
      for (const group of touched) group.notes++;
      catalogTotals.notes++;
      catalogTotals.units += count;
      const totals = split.get(day)![template];
      totals.notes++;
      totals.units += count;
      daily.units += count;
      customer.units += count;
      units += count;
      return {
        id: n.id,
        template,
        number: n.number,
        day,
        customerId: n.customer.id,
        customer: n.customer.nameAr,
        units: count,
        lines: n.lines.map(
          ({
            product,
            quantity,
            remarks,
            recipientName,
            sourceSetId,
            printedMainName,
            printedPieceName,
          }) => ({
            productId: sourceSetId ?? product.id,
            mainSet: sourceSetId ? (printedMainName ?? null) : null,
            piece: printedPieceName ?? null,
            pieceId: product.id,
            nameAr: product.nameAr,
            name:
              template === "ENGLISH_PICTURE"
                ? (printedMainName ?? product.nameEn ?? product.nameAr)
                : product.nameAr,
            nameEn:
              printedPieceName ?? printedMainName ?? product.nameEn ?? null,
            recipientName: recipientName ?? null,
            quantity,
            remarks,
          }),
        ),
      };
    });
  const ranked = (map: Map<string, Bucket>) =>
    Array.from(map.values()).sort(
      (a, b) => b.units - a.units || a.name.localeCompare(b.name, "ar"),
    );
  const byProduct = ranked(products);
  return {
    range,
    notes,
    units,
    total: notes.length,
    average: notes.length / days.size,
    days: [...days.values()].map((day) => ({
      ...day,
      byTemplate: split.get(day.name)!,
    })),
    byTemplate: (["ARABIC_STANDARD", "ENGLISH_PICTURE"] as const).map(
      (template) => {
        const { notes, units, products } = byTemplate[template];
        return { template, notes, units, top: ranked(products).slice(0, 10) };
      },
    ),
    products: byProduct,
    top: byProduct.filter((p) => p.units > 0).slice(0, 10),
    slow: [...byProduct].reverse().slice(0, 10),
    customers: ranked(customers),
    remarks: ranked(remarks),
  };
}
