import { parseNumericQuantity, quantityToken } from "@/lib/quantity";
import { defaults, type Catalog } from "../contracts";
import { match, normalizeArabic, words } from "../matching";
import { parseQuantity } from "../quantity";
import type { TextExtraction } from "./contracts";

export function normalizeIssueText(text: string) {
  return normalizeArabic(text)
    .replace(/([0-9])(?=\p{L})/gu, "$1 ")
    .replace(/(\p{L})(?=[+-]?[0-9])/gu, "$1 ");
}

// Keep original spellings alongside normalized tokens for the fallback.
function tokenize(text: string) {
  return text.match(itemTokens) ?? [];
}
const itemTokens = new RegExp(
  quantityToken + String.raw`|[^\s\p{Nd}]+?(?=[+−-]?(?:[.٫]?\p{Nd})|\s|$)`,
  "gu",
);
const quantityLabel = /^(?:ال)?كميه$/u;
const isQuantityLabel = (token?: string) =>
  Boolean(token && quantityLabel.test(normalizeArabic(token)));
const meters = /^(?:م|متر)$/u;

const filler = new Set([
  "ابعت",
  "ابعث",
  "عايز",
  "محتاج",
  "لو",
  "سمحت",
  "من",
  "فضلك",
  "please",
  "صرف",
  "مخزن",
]);
function trimFiller(tokens: string[]) {
  let start = 0;
  let end = tokens.length;
  while (start < end && filler.has(normalizeArabic(tokens[start]))) start++;
  while (end > start && filler.has(normalizeArabic(tokens[end - 1]))) end--;
  return tokens.slice(start, end);
}

const trigger =
  /(?<![\p{L}\p{M}])و?[اأإآٱ][\p{M}ـ]*ذ[\p{M}ـ]*ن[\p{M}ـ]*(?![\p{L}\p{M}])/gu;
export function firstNote(text: string) {
  const second = [...text.matchAll(trigger)][1];
  return {
    remainingText: second ? text.slice(second.index) : "",
    text: second
      ? text
          .slice(0, second.index)
          .replace(/(?:^|\s)و\s*$/u, "")
          .trimEnd()
      : text,
    multipleNotesDetected: Boolean(second),
  };
}

export function looksLikeIssueNote(text: string) {
  if (new RegExp(trigger.source, "u").test(text)) return true;
  const lines = text.split(/\r?\n/u).filter((line) => line.trim());
  if (lines.length === 1) {
    const tokens = tokenize(lines[0]);
    const amount = quantityAtEdge(tokens, "end");
    return Boolean(
      amount &&
      amount.count < tokens.length &&
      isQuantityLabel(tokens.at(-amount.count)),
    );
  }
  if (lines.length === 0) return false;
  const item = (line: string) => {
    const tokens = tokenize(line);
    return (
      tokens.some((token) => /\p{L}/u.test(token)) &&
      (quantityAtEdge(tokens, "start") || quantityAtEdge(tokens, "end"))
    );
  };
  return (
    lines.slice(1).every(item) &&
    (item(lines[0]) || /^\s*\p{L}/u.test(lines[0]))
  );
}

function quantityAtEdge(tokens: string[], side: "start" | "end") {
  const prefix = side === "start" && isQuantityLabel(tokens[0]) ? 1 : 0;
  const unit = tokens[side === "start" ? prefix + 1 : tokens.length - 1];
  const hasUnit = Boolean(unit && meters.test(normalizeArabic(unit)));
  const number = tokens[side === "start" ? prefix : tokens.length - 2];
  const size = (count: number) =>
    count +
    prefix +
    Number(side === "end" && isQuantityLabel(tokens.at(-count - 1)));
  if (hasUnit && number) {
    const value = parseNumericQuantity(number);
    if (value !== null) return { value, count: size(2) };
  }
  for (let count = Math.min(tokens.length - prefix, 3); count > 0; count--) {
    const phrase = normalizeIssueText(
      (side === "start"
        ? tokens.slice(prefix, prefix + count)
        : tokens.slice(-count)
      ).join(" "),
    );
    const numeric = parseNumericQuantity(phrase);
    if (numeric !== null) return { value: numeric, count: size(count) };
    if (!/^\p{L}+(?: و ?\p{L}+)?$/u.test(phrase)) continue;
    const value = parseQuantity(phrase);
    if (value === null) continue;
    if (phrase.includes(" ")) {
      const leading = parseQuantity(phrase.split(" ")[0]);
      if (leading === null || value <= leading) continue;
    }
    return { value, count: size(count) };
  }
  return null;
}

function splitItems(
  tokens: string[],
  products: Catalog["products"],
  limits: typeof defaults,
) {
  const parts: string[][] = [];
  let start = 0;
  for (let i = 1; i < tokens.length; i++) {
    if (!tokens[i].startsWith("و")) continue;
    const attached = tokens[i].slice(1);
    const following = attached || tokens[i + 1];
    if (!following) continue;
    if (attached && quantityAtEdge([tokens[i]], "start")) continue;
    const compound = quantityAtEdge(
      tokens.slice(i - 1, i + (attached ? 1 : 2)),
      "start",
    );
    if (compound && compound.count > 1) continue;
    if (attached && !quantityAtEdge([attached], "start")) {
      const tail = [attached, ...tokens.slice(i + 1)];
      const isProduct = tail
        .slice(0, 5)
        .some(
          (_, j) =>
            match(tail.slice(0, j + 1).join(" "), undefined, products, limits)
              .level === "GREEN",
        );
      if (!isProduct) continue;
    }
    parts.push(tokens.slice(start, i));
    if (attached) tokens[i] = attached;
    start = attached ? i : i + 1;
  }
  return [...parts, tokens.slice(start)].filter((part) => part.length);
}

const destination = /^و?[لب]?(?:ال)?(?:فندق|فرع)$/u;
export function preparse(
  text: string,
  catalog: Catalog,
  limits: typeof defaults,
): TextExtraction {
  const chunks = text
    .split(/[\r\n,،]+/u)
    .map(tokenize)
    .filter((tokens) => tokens.length);
  const first = trimFiller(chunks.shift() ?? []);
  const triggerIndex = first.findIndex((token) =>
    /^(?:و)?اذن$/u.test(normalizeArabic(token)),
  );
  let customerText = "";
  let customerId: string | null = null;
  const header = trimFiller(
    triggerIndex >= 0 ? first.slice(triggerIndex + 1) : first,
  );
  let remaining = header;
  for (let i = 1; i <= Math.min(header.length, 8); i++) {
    const phrase = header.slice(0, i).join(" ");
    const candidate = match(phrase, undefined, catalog.customers, limits);
    if (candidate.confidence !== 1) continue;
    customerText = phrase;
    customerId = candidate.id;
    remaining = header.slice(i);
  }
  if (triggerIndex >= 0 && !customerText) {
    const boundary = header.findIndex((token) =>
      quantityAtEdge([token], "start"),
    );
    customerText = header
      .slice(0, boundary < 0 ? undefined : boundary)
      .join(" ")
      .slice(0, 300);
    customerId = match(customerText, undefined, catalog.customers, limits).id;
    remaining = boundary < 0 ? [] : header.slice(boundary);
  }
  const lines: TextExtraction["lines"] = [];
  for (const chunk of [remaining, ...chunks]) {
    for (const item of splitItems(chunk, catalog.products, limits)) {
      const marker = item.findIndex((token) =>
        destination.test(words(token)[0] ?? ""),
      );
      const remarks =
        marker < 0 ? null : item.slice(marker).join(" ").slice(0, 300);
      let name = trimFiller(marker < 0 ? item : item.slice(0, marker));
      const exact =
        match(name.join(" "), undefined, catalog.products, limits)
          .confidence === 1;
      const label = exact ? -1 : name.findIndex(isQuantityLabel);
      const leading = exact || label > 0 ? null : quantityAtEdge(name, "start");
      const amount = exact ? null : (leading ?? quantityAtEdge(name, "end"));
      const quantity =
        amount && (label <= 0 || amount.count === name.length - label)
          ? amount.value
          : null;
      if (label > 0) name = name.slice(0, label);
      else if (amount) {
        name = leading
          ? name.slice(amount.count)
          : name.slice(0, -amount.count);
      }
      const spokenText = name.join(" ").slice(0, 300);
      if (!spokenText) {
        const previous = lines.at(-1);
        if (remarks && previous)
          Object.assign(previous, { remarks, isDestination: true });
        continue;
      }
      lines.push({
        spokenText,
        productId: match(spokenText, undefined, catalog.products, limits).id,
        quantity,
        remarks,
        isDestination: Boolean(remarks),
      });
      if (lines.length === 100) return { customerId, customerText, lines };
    }
  }
  return { customerId, customerText, lines };
}
