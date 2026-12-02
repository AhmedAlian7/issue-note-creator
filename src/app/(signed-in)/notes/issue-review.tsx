import { ar } from "@/lib/i18n";
import type { Draft } from "../voice/review-model";
import { NumberControl } from "./number-control";

const t = ar.notes;
const previewDate = new Intl.DateTimeFormat("ar-EG", {
  timeZone: "Africa/Cairo",
});

export function IssueReview({
  draft,
  customerName,
  name,
  amend,
  number,
  setNumber,
}: {
  draft: Draft;
  customerName?: string;
  name: (productId: string | null) => string | undefined;
  amend?: boolean;
  number?: number;
  setNumber: (number: number | undefined) => void;
}) {
  return (
    <section className="note-table" aria-labelledby="note-preview">
      <h2 id="note-preview">{t.preview}</h2>
      <dl>
        <dt>{ar.notePdf.customer}</dt>
        <dd>{customerName ?? t.choose}</dd>
        <dt>{ar.notePdf.date}</dt>
        <dd suppressHydrationWarning>{previewDate.format(new Date())}</dd>
        {!amend && (
          <>
            <dt>{ar.notePdf.number}</dt>
            <dd>
              <NumberControl value={number} onChange={setNumber} />
            </dd>
          </>
        )}
      </dl>
      <table>
        <thead>
          <tr>
            {[...ar.notePdf.headings].reverse().map((h) => (
              <th key={h} scope="col">
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {draft.lines.map((l, i) => (
            <tr key={l.key}>
              <td>{i + 1}</td>
              <td>{name(l.productId) ?? l.spokenText}</td>
              <td>{l.quantity}</td>
              <td className={l.redRemark ? "red-remark" : undefined}>
                {l.remarks}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}
