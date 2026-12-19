import { extractEdits } from "@/ai/groq";
import type { edits, EditContext } from "@/ai/edits";
import { match, normalize, normalizeArabic } from "@/ai/matching";
import { parseQuantity, recoverQuantity } from "@/ai/quantity";
import { parseIssueText } from "@/ai/text";
import { loadAiContext } from "@/server/ai-catalog";
import type { Prisma } from "@/server/db";
import { ar } from "@/lib/i18n";
import { parseNumericQuantity, quantityToken } from "@/lib/quantity";
import type { z } from "zod";
import { productName } from "../preview";
import type { Session } from "./model";

type Operation = z.infer<typeof edits>["operations"][number];
const quantityEdit = new RegExp(
  String.raw`^(?:خلي|غير)\s+(.+?)\s+(` +
    quantityToken +
    String.raw`)(?:\s*(?:م|متر))?$`,
  "u",
);
const key = (i: number) =>
  `00000000-0000-4000-8000-${String(i).padStart(12, "0")}`;
const bounded = (text: string) => text.trim().slice(0, 300);
const product = (
  spokenText: string,
  catalog: Awaited<ReturnType<typeof loadAiContext>>,
  proposed?: string | null,
) => {
  const {
    id: productId,
    candidates,
    level,
  } = match(spokenText, proposed, catalog.catalog.products, catalog.limits);
  return {
    spokenText,
    productId,
    candidates,
    level,
    sourceSetId: undefined,
    setGroupId: undefined,
  };
};

// Recognize common single corrections when the shared AI extractor is unavailable.
function direct(
  text: string,
  current: EditContext,
  customer: (name: string) => string | null,
): Operation[] {
  const phrase = normalizeArabic(text);
  const quantity = quantityEdit.exec(phrase);
  if (quantity) {
    const line = current.lines.filter(
      (item) => normalize(item.spokenText) === normalize(quantity[1]),
    );
    const value = parseNumericQuantity(quantity[2]);
    if (line.length === 1 && value !== null && value > 0)
      return [{ op: "setQuantity", key: line[0].key, quantity: value }];
  }
  const remove = /^(?:شيل|احذف|امسح)\s+(?:السطر\s+)?(.+)$/u.exec(phrase);
  if (remove) {
    const ordinals = [
      "الاول",
      "التاني",
      "التالت",
      "الرابع",
      "الخامس",
      "السادس",
      "السابع",
      "التامن",
      "التاسع",
      "العاشر",
    ];
    const ordinal = ordinals.indexOf(remove[1]);
    const line =
      current.lines[
        ordinal < 0 ? (parseQuantity(remove[1]) ?? 0) - 1 : ordinal
      ];
    if (line) return [{ op: "removeLine", key: line.key }];
  }
  const remark =
    /^(?:ضيف|اضف|غير)\s+ملاحظ[هة]\s+(.+)$/u.exec(text) ??
    /^(?:ضيف|اضف|غير)\s+ملاحظه\s+(.+)$/u.exec(phrase);
  if (remark)
    return [{ op: "setRemarks", key: null, remarks: bounded(remark[1]) }];
  const change = /^العميل\s+(.+?)(?:\s+مش\s+.+)?$/u.exec(phrase);
  const customerId = change && customer(change[1]);
  if (customerId) return [{ op: "changeCustomer", customerId }];
  return [];
}

export async function reviewEdits(
  tx: Prisma.TransactionClient,
  session: Session,
  text: string,
  onFallback: () => void,
) {
  const before = session.notes[0];
  const note = structuredClone(before);
  const context = await loadAiContext(tx);
  const { catalog, limits } = context;
  const rows = new Map(note.lines.map((line, i) => [key(i), line]));
  const changed = new Set<string>();
  const quantityChanges = new Set<string>();
  let nextLine = rows.size;
  let removed = false;
  const edit = session.edit;
  const customer = (spokenText: string) => {
    const { id, candidates, level } = match(
      spokenText,
      undefined,
      catalog.customers,
      limits,
    );
    return { id, spokenText, candidates, level };
  };
  async function add(text: string) {
    const parsed = await parseIssueText(text, { catalog, limits });
    for (const line of parsed.lines) {
      const added = key(nextLine++);
      rows.set(added, line);
      changed.add(added);
      quantityChanges.add(added);
    }
  }
  function apply(operations: Operation[]) {
    for (const op of operations) {
      if (op.op === "changeCustomer") {
        const entry = catalog.customers.find(
          (item) => item.id === op.customerId,
        );
        if (entry)
          note.customer = {
            id: entry.id,
            spokenText: entry.nameAr,
            level: "GREEN",
            candidates: [{ id: entry.id, nameAr: entry.nameAr, score: 1 }],
          };
        continue;
      }
      if (op.op === "addLine") {
        const added = key(nextLine++);
        rows.set(added, {
          ...product(op.line.spokenText, context, op.line.productId),
          quantity:
            op.line.quantity === 1 && !op.line.quantityText
              ? recoverQuantity(text, op.line.spokenText, null)
              : (op.line.quantity ??
                recoverQuantity(
                  text,
                  op.line.spokenText,
                  op.line.quantityText,
                )),
          remarks: op.line.remarks || ar.notes.defaultRemarks,
          isDestination: false,
        });
        changed.add(added);
        quantityChanges.add(added);
        continue;
      }
      for (const [key, line] of rows) {
        if (op.key !== null && op.key !== key) continue;
        if (op.op === "removeLine") {
          rows.delete(key);
          removed = true;
          continue;
        }
        if (op.op === "changeProduct")
          Object.assign(line, product(op.spokenText, context, op.productId));
        if (op.op === "setQuantity" && line.quantity !== op.quantity) {
          line.quantity = op.quantity;
          quantityChanges.add(key);
        }
        if (op.op === "setRemarks") line.remarks = op.remarks || null;
        changed.add(key);
      }
    }
  }
  if (edit?.field === "add") await add(text);
  else if (edit?.field === "customer") note.customer = customer(bounded(text));
  else if (edit?.field === "quantity") {
    const quantity = parseQuantity(text);
    if (quantity && !/\d+\s+\d+/u.test(normalizeArabic(text)))
      apply([{ op: "setQuantity", key: key(edit.line), quantity }]);
  } else if (edit?.field === "product") {
    const line = rows.get(key(edit.line));
    if (line) {
      Object.assign(line, product(bounded(text), context));
      changed.add(key(edit.line));
    }
  } else if (edit?.field === "remarks") {
    apply([
      {
        op: "setRemarks",
        key: key(edit.line),
        remarks: text === "مسح" ? "" : bounded(text),
      },
    ]);
  } else {
    const current: EditContext = {
      customerId: note.customer.id,
      lines: note.lines.map((line, i) => ({
        key: key(i),
        productId: line.productId,
        spokenText: productName(line),
        quantity: line.quantity ?? 0,
        remarks: line.remarks ?? "",
      })),
    };
    const operations =
      process.env.GROQ_API_KEY && process.env.PARSE_MODEL
        ? (
            await extractEdits(
              text,
              current,
              catalog,
              AbortSignal.timeout(6000),
            ).catch(() => {
              onFallback();
              return null;
            })
          )?.draft.operations
        : undefined;
    if (operations?.length) apply(operations);
    else {
      const simple = direct(text, current, (name) => customer(name).id);
      if (simple.length) apply(simple);
      else if (/^(?:ضيف|اضف)\s+(?!ملاحظه)/u.test(normalizeArabic(text)))
        await add(text.replace(/^\S+\s+/u, ""));
    }
  }
  note.lines = [...rows.values()];
  note.flags.unknownWordsDetected =
    !note.customer.id || note.lines.some((line) => !line.productId);
  if (
    note.lines.length > 100 ||
    JSON.stringify(note) === JSON.stringify(before)
  )
    return null;
  return {
    note,
    removed,
    changed: [...rows.keys()].flatMap((key, i) =>
      changed.has(key) ? [i] : [],
    ),
    quantityChanges: [...rows.keys()].flatMap((key, i) =>
      quantityChanges.has(key) ? [i] : [],
    ),
  };
}
