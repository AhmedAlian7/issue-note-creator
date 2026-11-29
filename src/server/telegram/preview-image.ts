import type { ParsedDraft } from "@/ai/text";
import { ar } from "@/lib/i18n";
import { renderImageWithChromium } from "@/pdf/chromium";
import { customerName, productName } from "./preview";

const t = ar.telegram;
const cairo = new Intl.DateTimeFormat("en-GB", { timeZone: "Africa/Cairo" });
const escape = (text: string) =>
  text
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");

export function previewImageHtml(note: ParsedDraft, now: number) {
  const total = note.lines.reduce((sum, line) => sum + (line.quantity ?? 0), 0);
  const rows = note.lines
    .map(
      (line, i) => `<tr>
        <td class="num">${String(i + 1).padStart(2, "0")}</td>
        <td>${escape(productName(line))}${
          line.remarks
            ? `<small>${escape(t.previewRemarks(line.remarks))}</small>`
            : ""
        }</td>
        <td class="num">${escape(String(line.quantity ?? "—"))}</td>
      </tr>`,
    )
    .join("");
  return `<!doctype html>
<html lang="ar" dir="rtl">
<head><meta charset="utf-8"><style>
  body { margin: 0; padding: 24px; font-family: "Segoe UI", Tahoma, sans-serif; background: #f8f7f5; color: #171717; }
  .card { background: #fff; border: 1px solid #d7d5d0; border-radius: 6px; padding: 24px; max-width: 720px; }
  h1 { font-size: 22px; margin: 0 0 12px; }
  p { margin: 4px 0; }
  table { width: 100%; border-collapse: collapse; margin-top: 16px; }
  th, td { border-block-end: 1px solid #e5e3df; padding: 10px 6px; text-align: start; font-size: 17px; }
  th { color: #5d5b57; font-weight: 600; }
  td small { display: block; color: #5d5b57; font-size: 14px; margin-top: 4px; }
  .num { font-variant-numeric: tabular-nums; color: #5d5b57; width: 3rem; }
  footer { margin-top: 16px; font-weight: 700; }
</style></head>
<body><div class="card">
  <h1>${escape(t.previewTitle)}</h1>
  <p>${escape(t.previewCustomer(customerName(note)))}</p>
  <p>${escape(t.previewDate(cairo.format(now)))}</p>
  <table><thead><tr><th>#</th><th>${escape(ar.notes.product)}</th><th>${escape(ar.notes.quantity)}</th></tr></thead>
  <tbody>${rows}</tbody></table>
  <footer>${escape(t.previewTotal(total))}</footer>
</div></body></html>`;
}

export function renderPreviewPng(note: ParsedDraft, now: number) {
  return renderImageWithChromium(previewImageHtml(note, now));
}
