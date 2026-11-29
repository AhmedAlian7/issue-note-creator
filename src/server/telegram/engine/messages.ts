import { ar } from "@/lib/i18n";
import type { Keyboard } from "../api";
import type { Action, Question, Session } from "./model";

const t = ar.telegram;
const number = new Intl.NumberFormat("ar-EG", { useGrouping: false }).format;
const short = (text: string) =>
  text.length > 56 ? text.slice(0, 55) + "…" : text;

export function questionPages(session: Session) {
  const pages: { text: string; keyboard: Keyboard }[] = [];
  let page = { text: t.questions, keyboard: [] as Keyboard };
  let buttonCount = 0;
  for (const [index, q] of session.questions.entries()) {
    const n = number(index + 1);
    const buttons: Keyboard = [];
    const row = (...options: [string, string][]) =>
      buttons.push(
        options.map(([text, code]) => ({
          text: t.option(n, short(text)),
          callback_data: `q:${session.draftVersion}:${q.id}:${code}`,
        })),
      );
    const choices = () => {
      for (const [i, option] of q.choices.entries())
        row([option.nameAr, String(i + 1)]);
    };
    const label = questionLabel(q, session, row, choices);
    const line =
      "\n" +
      t.option(
        n,
        session.notes.length > 1
          ? t.noteQuestion(number(q.note + 1), label)
          : label,
      );
    const addedButtons = buttons.reduce((count, row) => count + row.length, 0);
    if (
      page.text.length + line.length > 3900 ||
      buttonCount + addedButtons > 90
    ) {
      pages.push(page);
      page = { text: t.questions, keyboard: [] };
      buttonCount = 0;
    }
    page.text += line;
    page.keyboard.push(...buttons);
    buttonCount += addedButtons;
  }
  if (session.questions.length) pages.push(page);
  for (const [i, entry] of pages.entries()) {
    const navigation = [];
    if (i > 0)
      navigation.push({
        text: t.previous,
        callback_data: `p:${session.draftVersion}:${i - 1}`,
      });
    if (i + 1 < pages.length)
      navigation.push({
        text: t.next,
        callback_data: `p:${session.draftVersion}:${i + 1}`,
      });
    if (navigation.length) entry.keyboard.push(navigation);
    if (session.history.length)
      entry.keyboard.push([
        { text: t.undo, callback_data: `r:${session.draftVersion}:undo` },
      ]);
  }
  return pages;
}

function questionLabel(
  q: Question,
  session: Session,
  row: (...options: [string, string][]) => void,
  choices: () => void,
) {
  const phrase = short(q.phrase);
  const note = session.notes[q.note];
  switch (q.kind) {
    case "customer": {
      const unknown = Boolean(phrase) && note.customer.level === "RED";
      choices();
      row(
        [t.otherCustomer, "o"],
        ...(unknown ? [[t.askAdmin, "a"] as [string, string]] : []),
      );
      if (q.search) return t.customerSearch;
      if (unknown) return t.customerUnknown(phrase);
      return phrase ? t.customerUnsure(phrase) : t.customerMissing;
    }
    case "product": {
      const unknown = note.lines[q.line!].level === "RED";
      if (!unknown || q.search) choices();
      if (unknown) row([t.addProduct, "n"], [t.otherProduct, "o"]);
      else row([t.newProduct, "n"]);
      if (q.search) return t.productSearch;
      return unknown ? t.productUnknown(phrase) : t.productUnsure(phrase);
    }
    case "name":
      row([t.confirmProduct, "k"], [t.otherProduct, "o"]);
      return t.confirmName(q.phrase);
    case "quantity":
      return t.quantity(phrase);
    case "unusual":
      row([t.confirmQuantity, "k"]);
      return t.unusual(phrase, number(note.lines[q.line!].quantity!));
    case "split":
      row([t.split, "s"], [t.firstOnly, "f"]);
      return t.moreNotes;
    case "items":
      return t.noItems;
  }
}

export function draftPrompt(session: Session): Action {
  const prompt = session.prompt!;
  return {
    type: "reply",
    text: prompt.text ? t.incomingPrompt : t.newPrompt,
    keyboard: [
      [
        {
          text: t.keepDraft,
          callback_data: `d:${session.draftVersion}:${prompt.id}:k`,
        },
        {
          text: t.replaceDraft,
          callback_data: `d:${session.draftVersion}:${prompt.id}:n`,
        },
      ],
    ],
  };
}
