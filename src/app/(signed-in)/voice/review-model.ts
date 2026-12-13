import type { VoiceResult } from "@/ai/pipeline";
import { ar } from "@/lib/i18n";
import { expandSet, type SetComponent } from "@/lib/product-sets";
export type ParsedLine = VoiceResult["draft"]["lines"][number];
export type Line = Pick<ParsedLine, "productId" | "quantity"> &
  Partial<Pick<ParsedLine, "candidates" | "spokenText">> & {
    key: string;
    level?: "RED" | "GREEN" | "YELLOW";
    recipientName?: string | null;
    remarks: string;
    redRemark: boolean;
  };
export type Draft = {
  customerId: string | null;
  lines: Line[];
  transcript?: string;
};
export type Item = { id: string; nameAr: string; active: boolean };
export type ReviewProduct = Item & {
  kind?: "PIECE" | "SET";
  components?: SetComponent[];
};
export function expandReviewLine(
  line: Line,
  product: ReviewProduct | undefined,
  available: number,
): Line[] | null {
  if (
    product?.kind !== "SET" ||
    line.level === "RED" ||
    line.level === "YELLOW"
  )
    return [line];
  const pieces = expandSet(
    product.active ? (product.components ?? []) : [],
    line.quantity,
  );
  return pieces && pieces.length <= available
    ? pieces.map(({ id, nameAr, quantity }, index) => ({
        ...line,
        key: index === 0 ? line.key : crypto.randomUUID(),
        productId: id,
        quantity,
        spokenText: nameAr,
        candidates: [{ id, nameAr, score: 1 }],
      }))
    : null;
}
export function reviewLine(l: ParsedLine): Line {
  return {
    ...l,
    key: crypto.randomUUID(),
    level:
      l.level === "GREEN" ? "GREEN" : l.level === "YELLOW" ? "YELLOW" : "RED",
    remarks: l.remarks ?? "",
    redRemark: false,
  };
}
export function fromSpeech(r: VoiceResult): Draft {
  return {
    customerId: r.draft.customer.customerId,
    lines: r.draft.lines.map(reviewLine),
    transcript: r.transcript,
  };
}
export function blockers(d: Draft) {
  const f = ar.flow;
  return [
    !d.customerId && ar.notes.choose,
    !d.lines.length && f.needLine,
    d.lines.length > 500 && f.tooMany,
    d.lines.some((l) => l.level === "RED" || !l.productId) && f.needRed,
    d.lines.some((l) => l.level === "YELLOW") && f.needYellow,
    d.lines.some(
      (l) =>
        !Number.isFinite(l.quantity) ||
        l.quantity <= 0 ||
        l.quantity > 2147483647,
    ) && f.qty,
  ]
    .filter(Boolean)
    .join(" · ");
}
