import type { ParsedDraft } from "@/ai/text";
import { ar } from "@/lib/i18n";
import type { Keyboard } from "./api";
import type { Session } from "./engine/model";

const t = ar.telegram;
export const previewDate = new Intl.DateTimeFormat("en-GB", {
  timeZone: "Africa/Cairo",
});
const rtl = "\u200f";
const isolate = (text: string) => "\u2068" + text + "\u2069";
const shorten = (text: string, limit: number) =>
  text.length > limit ? text.slice(0, limit - 1) + "…" : text;
const clean = (text: string) => text.replace(/[\r\n\p{Cf}]/gu, " ");
export const serial = (i: number) => String(i + 1).padStart(2, "0");
export const customerName = (note: ParsedDraft) =>
  note.customer.candidates.find((entry) => entry.id === note.customer.id)
    ?.nameAr ?? note.customer.spokenText;
export const productName = (line: ParsedDraft["lines"][number]) =>
  line.candidates.find((entry) => entry.id === line.productId)?.nameAr ??
  line.spokenText;

export type PreviewMode = "text" | "numbered" | "image";
export function formatPreview(
  note: ParsedDraft,
  {
    mode = "text",
    now = Date.now(),
    changed = [],
    removed = false,
  }: {
    mode?: PreviewMode;
    now?: number;
    changed?: number[];
    removed?: boolean;
  } = {},
) {
  const separator = "──────────────";
  const table = mode === "text";
  const cleanField = (value: string) =>
    table ? clean(value) : clean(value).replaceAll("|", " ");
  const header = [
    t.previewTitle,
    t.previewCustomer(isolate(cleanField(customerName(note)))),
    t.previewDate(isolate(previewDate.format(now))),
    ...(table ? [separator] : []),
  ];
  const footer = [
    ...(table ? [separator] : []),
    t.previewTotal(
      note.lines.reduce((sum, line) => sum + (line.quantity ?? 0), 0),
    ),
  ];
  if (removed) footer.unshift(t.previewRemoved);
  const fields = note.lines.map((line, i) => ({
    prefix:
      (changed.includes(i) ? "✦ " : "") +
      (table ? isolate(serial(i)) + " | " : isolate(serial(i) + ".") + " "),
    name: cleanField(productName(line)),
    suffix: table
      ? " | " + isolate(String(line.quantity ?? "—"))
      : " — " + isolate(String(line.quantity ?? "—")),
    remarks: cleanField(line.remarks ?? ""),
  }));
  const render = (limit: number) =>
    [
      ...header,
      ...fields.flatMap(({ prefix, name, suffix, remarks }) => {
        const row = prefix + isolate(shorten(name, limit)) + suffix;
        if (!remarks) return [row];
        const remark = t.previewRemarks(isolate(shorten(remarks, limit)));
        return table ? [row, remark] : [row + " · " + remark];
      }),
      ...footer,
    ]
      .map((line) => rtl + line)
      .join("\n");
  // Telegram caps message text at 4096 characters. Preserve each row and its quantity.
  let limit = 300;
  let text = render(limit);
  while (text.length > 3900 && limit > 1) {
    limit = Math.max(1, Math.floor(limit / 2));
    text = render(limit);
  }
  if (text.length > 3900) {
    const compact = fields.map(
      ({ prefix, name, suffix }) => prefix + shorten(name, 4) + suffix,
    );
    return [...header, ...compact, ...footer]
      .map((line) => rtl + line)
      .join("\n");
  }
  return text;
}

const pageSize = 20;
export function reviewMessage(
  session: Session,
  now: number,
  mode: PreviewMode = "text",
) {
  const note = session.notes[0];
  const text = formatPreview(note, {
    mode,
    now,
    changed: session.changed,
    removed: session.removed,
  });
  const button = (text: string, action: string) => ({
    text,
    callback_data: `r:${session.draftVersion}:${action}`,
  });
  const edit = session.edit;
  const keyboard: Keyboard = [];
  if (session.receipt)
    return { text, keyboard: [[button(t.retryPdf, "confirm")]] };
  const back = [button(t.back, "back")];
  const undo = session.history.length ? [button(t.undo, "undo")] : [];
  if (!edit) {
    if (session.duplicateWarning) {
      return {
        text: t.duplicateWarning(session.duplicateNote) + "\n\n" + text,
        keyboard: [
          [button(t.confirmDuplicate, "confirmDuplicate")],
          [button(t.edit, "menu"), button(t.cancelButton, "cancel")],
        ],
      };
    }
    keyboard.push([
      button(t.confirm, "confirm"),
      button(t.edit, "menu"),
      button(t.cancelButton, "cancel"),
    ]);
    if (undo.length) keyboard.push(undo);
    return {
      text:
        session.notes.length > 1
          ? text + "\n" + t.previewMore(session.notes.length - 1)
          : text,
      keyboard,
    };
  }
  const { line, field } = edit;
  const name = note.lines[line] && productName(note.lines[line]);
  if (field === "menu") {
    for (const [i, item] of note.lines.entries()) {
      if (i >= line && i < line + pageSize)
        keyboard.push([
          button(
            serial(i) + " · " + shorten(productName(item), 40),
            `line:${i}`,
          ),
        ]);
    }
    const pages = [];
    if (line > 0) pages.push(button(t.back, `menu:${line - pageSize}`));
    if (line + pageSize < note.lines.length)
      pages.push(button(t.next, `menu:${line + pageSize}`));
    if (pages.length) keyboard.push(pages);
    keyboard.push([
      button(t.addLine, "add"),
      button(t.changeCustomer, "customer"),
    ]);
  } else if (field === "line") {
    keyboard.push(
      [
        button(t.changeQuantity, `quantity:${line}`),
        button(t.changeProduct, `product:${line}`),
      ],
      [
        button(t.setRemarks, `remarks:${line}`),
        button(t.deleteLine, `delete:${line}`),
      ],
    );
  } else if (field === "customer") {
    for (const [i, recent] of session.recent.entries())
      keyboard.push([button(shorten(recent.nameAr, 56), `recent:${i}`)]);
  }
  const prompts = {
    menu: t.editMenu,
    line: t.editLine(serial(line)),
    quantity: t.quantity(shorten(name ?? "", 56)),
    product: t.productSearch,
    add: t.editAdd,
    customer: t.customerSearch,
    remarks: t.editRemarks,
  };
  keyboard.push(back);
  return { text: prompts[field] + "\n\n" + text, keyboard };
}
