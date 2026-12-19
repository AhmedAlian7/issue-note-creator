import {
  defaults,
  selections,
  type Catalog,
  type Entry,
  type Selection,
} from "./contracts";
import { match, normalize, words } from "./matching";
import { parseQuantity } from "./quantity";
import { expandSet } from "@/lib/product-sets";
import { formatItemText } from "@/lib/item-text";
import { ar } from "@/lib/i18n";

type Candidate = {
  id: string;
  nameAr: string;
  score: number;
  sourceSetId?: string;
};
export type PictureLine = {
  productId: string | null;
  spokenText: string;
  quantity: number;
  recipientName?: string | null;
  remarks: string;
  candidates: Candidate[];
  level: "RED" | "YELLOW" | "GREEN";
  confidence: number;
  unmatched: boolean;
  sourceSetId?: string;
  setGroupId?: string;
};

// Keep the original spelling in contention. E.g. the first letter of برلين
// is part of the name. Bound combinations for long, untrusted transcripts.
function variants(text: string) {
  const tokens = words(text);
  if (tokens.length > 24) return [];
  let forms = [""];
  for (const token of tokens) {
    const options = new Set([
      token,
      token.replace(/^و/, ""),
      token.replace(/^و?[بل]/, ""),
      token.replace(/^و?لل/, ""),
    ]);
    forms = [...options]
      .filter(Boolean)
      .flatMap((t) => forms.map((prefix) => prefix + " " + t))
      .slice(0, 64);
  }
  return forms;
}
function fuzzy(
  text: string,
  entries: Entry[],
  limits = defaults,
  proposed?: string | null,
) {
  return match(text, proposed, entries, limits, variants(text));
}
function members(set: Entry, catalog: Catalog) {
  return catalog.products.filter((p) =>
    set.components?.some((c) => c.piece.active && c.piece.id === p.id),
  );
}
function parents(piece: Entry, catalog: Catalog) {
  return catalog.products.filter((p) =>
    p.components?.some((c) => c.piece.id === piece.id && c.piece.active),
  );
}
const exclusion = /\s+(?:من\s+غير|ما\s*عدا|بدون)\s+/u;
const joiner = /\s+و\s*/u;
function familySuffix(set: Entry, text: string) {
  return [set.nameAr, ...set.aliases, set.nameEn ?? ""].some(
    (n) =>
      n.includes(" ") && normalize(n.split(" ").at(-1)!) === normalize(text),
  );
}
function family(text: string, sets: Entry[], limits = defaults) {
  const tokens = text.trim().split(/\s+/);
  // Prefer the longest exact set name. Short family suffixes like برلين
  // are useful only alongside a piece, never as a guessed whole set.
  let best:
    | {
        set: Entry;
        rest: string;
        score: number;
        spoken: string;
        suffix: boolean;
      }
    | undefined;
  for (const set of sets) {
    const names = [set.nameAr, ...set.aliases, set.nameEn ?? ""].filter(
      Boolean,
    );
    const suffixes = names.flatMap((n) =>
      n.includes(" ") ? [n.split(" ").at(-1)!] : [],
    );
    for (const size of new Set(
      [...names, ...suffixes]
        .map((n) => n.split(/\s+/).length)
        .sort((a, b) => b - a),
    )) {
      for (let i = 0; i + size <= tokens.length; i++) {
        const spoken = tokens.slice(i, i + size).join(" ");
        const rest = [...tokens.slice(0, i), ...tokens.slice(i + size)].join(
          " ",
        );
        const suffix = !!rest && familySuffix(set, spoken);
        const score = fuzzy(spoken, [set], limits).confidence;
        const strength = suffix ? 1 : score;
        if (strength >= limits.yellow && (!best || strength > best.score))
          best = {
            set,
            rest,
            score: strength,
            spoken,
            suffix: suffix && score < 1,
          };
      }
    }
  }
  return best;
}
function pieceWords(text: string, set: Entry, limits = defaults) {
  const f = family(text, [set], limits);
  return f?.rest || text;
}
function splitItems(body: string, catalog: Catalog) {
  // Do not break a catalog name such as وسط مية وتمانين at the conjunction.
  const chunks = body.split(joiner).filter(Boolean);
  const items: string[] = [];
  for (let i = 0; i < chunks.length; i++) {
    const joined = chunks[i] + " و" + chunks[i + 1];
    if (
      i + 1 < chunks.length &&
      catalog.products.some((p) =>
        [p.nameAr, ...p.aliases].some(
          (n) => n.includes(" و") && normalize(joined).includes(normalize(n)),
        ),
      )
    ) {
      items.push(joined);
      i++;
    } else items.push(chunks[i]);
  }
  return items;
}
function fallbackItem(
  raw: string,
  catalog: Catalog,
  limits = defaults,
): Selection[] {
  const sets = catalog.products.filter((p) => p.kind === "SET");
  const recipient = raw.match(
    /(?:\s+[-–—]\s+|\s+(?:للعميل\s+|باسم\s+|لـ?\s+|ل(?=[أإميوسع])))(.+)$/u,
  );
  const [body, omit] = raw.slice(0, recipient?.index).trim().split(exclusion);
  const items = splitItems(body, catalog);
  // A single qualifier can identify several pieces in the same phrase.
  const named = items
    .map((item) => family(item, sets, limits))
    .filter((f) => f && f.rest && f.score >= limits.green);
  const shared =
    new Set(named.map((f) => f?.set.id)).size === 1 ? named[0]?.set : undefined;
  return items.map((item, index) => {
    const parts = item.trim().split(/\s+/);
    let quantityText = null;
    if (parts.length > 1 && parseQuantity(parts[0]))
      quantityText = parts.shift()!;
    else if (
      parts.length > 1 &&
      parseQuantity(parts.at(-1)!) &&
      !catalog.products.some((p) => fuzzy(item, [p]).confidence === 1)
    )
      quantityText = parts.pop()!;
    const spoken = parts.join(" ");
    const spokenText = omit ? spoken + " بدون " + omit : spoken;
    const common = {
      spokenText,
      quantityText,
      quantity: parseQuantity(quantityText ?? "") ?? 1,
      remarks: null,
      recipientName:
        index === items.length - 1 || shared
          ? recipient?.[1]?.trim() || null
          : null,
      componentIds: [],
      excludedComponentIds: [],
    };
    const found = family(spoken, sets, limits);
    const whole = fuzzy(spoken, catalog.products, limits);
    if (found && found.score >= whole.confidence) {
      const { set, rest, score } = found;
      const children = members(set, catalog);
      const resolve = (name: string) => fuzzy(name, children, limits).id;
      if (omit) {
        const ids = omit.split(joiner).map(resolve);
        if (!ids.includes(null))
          return {
            ...common,
            mode: "WHOLE_SET",
            productId: set.id,
            confidence: score,
            excludedComponentIds: ids as string[],
          };
        return { ...common, mode: "SINGLE", productId: null, confidence: 0 };
      }
      if (!rest)
        return {
          ...common,
          mode: "WHOLE_SET",
          productId: set.id,
          confidence: score,
        };
      const child = resolve(rest);
      if (child)
        return {
          ...common,
          mode: "COMPONENTS",
          productId: set.id,
          confidence: score,
          componentIds: [child],
        };
    }
    if (
      !found &&
      shared &&
      whole.id &&
      members(shared, catalog).some((p) => p.id === whole.id)
    ) {
      return {
        ...common,
        spokenText: spoken + " " + shared.nameAr,
        mode: "COMPONENTS",
        productId: shared.id,
        confidence: whole.confidence,
        componentIds: [whole.id],
      };
    }
    const proposed = catalog.products.find((p) => p.id === whole.id);
    return {
      ...common,
      mode: "SINGLE",
      productId: proposed?.kind === "SET" ? null : whole.id,
      confidence: whole.confidence,
    };
  });
}
export function fallbackSelections(
  text: string,
  catalog: Catalog,
  limits = defaults,
) {
  const body = text.trim().replace(/^[اإأ]ذن\s+(?:صرف\s+)?/u, "");
  const customer = catalog.customers.find((c) =>
    [c.nameAr, ...c.aliases].some(
      (n) =>
        normalize(n) ===
        normalize(
          body
            .split(/[\s،,]+/)
            .slice(0, n.split(/\s+/).length)
            .join(" "),
        ),
    ),
  );
  const customerText = customer
    ? ([customer.nameAr, ...customer.aliases]
        .map((n) =>
          body
            .split(/[\s،,]+/)
            .slice(0, n.split(/\s+/).length)
            .join(" "),
        )
        .find((s) =>
          [customer.nameAr, ...customer.aliases].some(
            (n) => normalize(s) === normalize(n),
          ),
        ) ?? "")
    : "";
  return {
    customerText,
    customerId: customer?.id ?? null,
    lines: body
      .slice(customerText.length)
      .split(/[،,\n]+/)
      .map((v) => v.trim())
      .filter(Boolean)
      .flatMap((s) => fallbackItem(s, catalog, limits)),
  };
}

function choices(
  candidates: Candidate[],
  catalog: Catalog,
  scope?: Entry,
): Candidate[] {
  return candidates
    .flatMap((c) => {
      const p = catalog.products.find((p) => p.id === c.id)!;
      const sets = scope ? [scope] : parents(p, catalog);
      return sets.length
        ? sets.map((s) => ({
            ...c,
            sourceSetId: s.id,
            nameAr: formatItemText(
              s.nameEn ?? s.nameAr,
              p.nameEn ?? p.nameAr,
              null,
            ),
          }))
        : [c];
    })
    .slice(0, 3);
}
export function verifySelections(
  input: unknown,
  catalog: Catalog,
  limits = defaults,
) {
  const draft = selections.parse(input);
  if (
    draft.customerId &&
    !catalog.customers.some((c) => c.id === draft.customerId)
  )
    throw Error("Unknown customer");
  const lines: PictureLine[] = [];
  for (const item of draft.lines) {
    const product = catalog.products.find((p) => p.id === item.productId);
    const { componentIds, excludedComponentIds, mode, spokenText } = item;
    const specific = mode === "COMPONENTS";
    const ids = specific ? componentIds : excludedComponentIds;
    if (
      (item.productId !== null && !product) ||
      (mode === "SINGLE" ? product?.kind === "SET" : product?.kind !== "SET") ||
      specific !== Boolean(componentIds.length) ||
      (mode !== "WHOLE_SET" && excludedComponentIds.length) ||
      ids.some(
        (id) => !product || !members(product, catalog).some((p) => p.id === id),
      )
    )
      throw Error("Invalid catalog selection");
    const quantity = item.quantity ?? 1;
    const base = {
      quantity,
      spokenText,
      recipientName: item.recipientName?.trim() || null,
      remarks: item.remarks ?? ar.notes.defaultRemarks,
    };
    const [phrase, omit] = spokenText.split(exclusion);
    if (mode === "SINGLE" || !product) {
      const result = fuzzy(
        phrase,
        catalog.products,
        limits,
        item.productId ?? undefined,
      );
      const candidates = choices(result.candidates, catalog);
      const sourceSetId = candidates[0]?.sourceSetId;
      const ambiguous = candidates[1]?.score === result.confidence;
      lines.push({
        ...base,
        ...result,
        candidates,
        productId: result.id,
        level:
          result.id &&
          (ambiguous ||
            !product ||
            catalog.products.find((p) => p.id === result.id)?.kind === "SET")
            ? "YELLOW"
            : result.level,
        ...(result.id && sourceSetId
          ? { sourceSetId, setGroupId: crypto.randomUUID() }
          : {}),
      });
      continue;
    }
    const sets = catalog.products.filter((p) => p.kind === "SET");
    const familyMatch = family(phrase, sets, limits);
    const setResult = fuzzy(
      familyMatch?.spoken ?? phrase,
      sets,
      limits,
      product.id,
    );
    const children = members(product, catalog);
    const fragments = splitItems(specific ? phrase : (omit ?? ""), catalog);
    const childMatches = ids.map((id, i) =>
      fuzzy(
        pieceWords(fragments[i] ?? "", product, limits),
        children,
        limits,
        id,
      ),
    );
    const components = product.components?.filter((c) => c.piece.active) ?? [];
    const pieces = expandSet(
      components,
      quantity,
      specific ? { include: ids } : { exclude: ids },
    );
    const suffix =
      familyMatch?.suffix &&
      familyMatch.set.id === product.id &&
      specific &&
      sets.filter((p) => familySuffix(p, familyMatch.spoken)).length === 1;
    const setOk =
      suffix || (setResult.level === "GREEN" && setResult.id === product.id);
    const childMatch = childMatches.find((m) => m.level !== "GREEN");
    const unsafe =
      !specific &&
      (familyMatch?.rest ||
        Boolean(omit) !== Boolean(ids.length) ||
        (omit && fragments.length !== ids.length));
    const single = product.singleLineSet && !specific && !ids.length;
    if (
      !pieces ||
      lines.length + (single ? 1 : pieces.length) > 500 ||
      !setOk ||
      childMatch ||
      unsafe ||
      (specific && fragments.length !== ids.length)
    ) {
      const result = specific && childMatch ? childMatch : setResult;
      lines.push({
        ...base,
        productId: result.id,
        unmatched: !result.id,
        level: result.id ? "YELLOW" : "RED",
        confidence: result.confidence,
        candidates:
          specific && childMatch
            ? choices(childMatch.candidates, catalog, product)
            : result.candidates,
      });
      continue;
    }
    if (single) {
      lines.push({
        ...base,
        productId: product.id,
        level: "GREEN",
        unmatched: false,
        confidence: setResult.confidence,
        candidates: setResult.candidates,
      });
      continue;
    }
    const previous = lines.at(-1);
    const group =
      specific &&
      previous?.sourceSetId === product.id &&
      previous.setGroupId &&
      !lines.some(
        (l) =>
          l.setGroupId === previous.setGroupId && ids.includes(l.productId!),
      )
        ? previous.setGroupId
        : crypto.randomUUID();
    for (const [i, p] of pieces.entries()) {
      lines.push({
        ...base,
        spokenText: specific ? fragments[i] : p.nameAr,
        productId: p.id,
        quantity: p.quantity,
        sourceSetId: product.id,
        setGroupId: group,
        confidence: Math.min(
          suffix ? 1 : setResult.confidence,
          childMatches[i]?.confidence ?? 1,
        ),
        level: "GREEN",
        unmatched: false,
        candidates: choices(
          childMatches[i]?.candidates ?? [
            { id: p.id, nameAr: p.nameAr, score: 1 },
          ],
          catalog,
          product,
        ),
      });
    }
  }
  return { ...draft, lines };
}
