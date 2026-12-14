import type { NoteTemplate } from "@/generated/prisma/enums";
import { match } from "@/ai/matching";
import { normalizeArabic } from "@/lib/note-filters";
import { defaults } from "@/ai/contracts";
import type { VoiceResult } from "@/ai/pipeline";
import { ar } from "@/lib/i18n";
import { expandSet, type SetComponent } from "@/lib/product-sets";
export type ParsedLine = VoiceResult["draft"]["lines"][number];
export type Line = Pick<ParsedLine, "productId" | "quantity"> &
  Partial<Pick<ParsedLine, "candidates" | "spokenText">> & {
    key: string;
    sourceSetId?: string | null;
    setGroupId?: string | null;
    level?: "RED" | "GREEN" | "YELLOW";
    selections?: Partial<Record<NoteTemplate, string>>;
    recipientName?: string | null;
    remarks: string;
    redRemark: boolean;
  };
export type Draft = {
  template?: NoteTemplate;
  customerId: string | null;
  lines: Line[];
  transcript?: string;
};
export type Item = {
  defaultTemplate?: NoteTemplate;
  id: string;
  nameAr: string;
  active: boolean;
};
export type ReviewProduct = Item & {
  catalog?: NoteTemplate;
  nameEn?: string | null;
  thumbnail?: string;
  kind?: "PIECE" | "SET";
  components?: SetComponent[];
};
export function expandReviewLine(
  line: Line,
  product: ReviewProduct | undefined,
  available: number,
  catalog?: ReviewProduct[],
): Line[] | null {
  if (
    catalog &&
    product?.catalog === "ENGLISH_PICTURE" &&
    product.kind === "PIECE" &&
    line.level === "GREEN"
  ) {
    const parents = catalog.filter(
      (p) => p.active && p.components?.some((c) => c.piece.id === product.id),
    );
    if (parents.length === 1)
      return [{ ...line, sourceSetId: parents[0].id, setGroupId: line.key }];
    if (parents.length > 1)
      return [
        {
          ...line,
          level: "YELLOW",
          candidates: parents
            .slice(0, 3)
            .map((s) => ({
              sourceSetId: s.id,
              id: product.id,
              nameAr: s.nameEn + " – " + product.nameEn,
              score: 1,
            })),
        },
      ];
  }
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
        ...(product.catalog === "ENGLISH_PICTURE"
          ? { sourceSetId: product.id, setGroupId: line.key }
          : {}),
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
    template: r.draft.template,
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

export type Product = ReviewProduct & { aliases: string[] };
export function switchTemplate(
  draft: Draft,
  template: NoteTemplate,
  products: Product[],
  limits = defaults,
): Draft {
  const current = draft.template ?? "ARABIC_STANDARD";
  if (template === current) return { ...draft, template };
  const choices = products.filter((p) => p.active && p.catalog === template);
  const lines = draft.lines.map((line) => {
    const previous = products.find((p) => p.id === line.productId);
    const spokenText = line.spokenText || previous?.nameAr || "";
    const selections = { ...line.selections };
    if (
      previous &&
      previous.catalog === current &&
      (!line.level || line.level === "GREEN")
    )
      selections[current] = previous.id;
    const restored = choices.find((p) => p.id === selections[template]);
    const result = match(spokenText, undefined, choices, limits);
    const product = restored ?? choices.find((p) => p.id === result.id);
    const parents =
      template === "ENGLISH_PICTURE" && product
        ? choices.filter((p) =>
            p.components?.some((c) => c.piece.id === product.id),
          )
        : [];
    const origin =
      restored && line.sourceSetId
        ? line.sourceSetId
        : parents.length === 1
          ? parents[0].id
          : undefined;
    const ambiguous = parents.length > 1 && !origin;
    return {
      ...line,
      selections,
      spokenText,
      productId: product?.id ?? null,
      ...(template === "ENGLISH_PICTURE"
        ? {
            sourceSetId: origin,
            setGroupId: origin
              ? (line.setGroupId ?? crypto.randomUUID())
              : undefined,
          }
        : {}),
      candidates: ambiguous
        ? parents
            .slice(0, 3)
            .map((s) => ({
              id: product!.id,
              sourceSetId: s.id,
              nameAr: s.nameEn + " – " + product!.nameEn,
              score: result.confidence,
            }))
        : result.candidates,
      level:
        product?.kind === "SET" || ambiguous
          ? ("YELLOW" as const)
          : restored
            ? ("GREEN" as const)
            : result.level,
    };
  });
  return { ...draft, template, lines };
}
export function productSearchNames(p: Product) {
  return [p.nameAr, ...p.aliases, ...(p.nameEn ? [p.nameEn] : [])].map(
    normalizeArabic,
  );
}
