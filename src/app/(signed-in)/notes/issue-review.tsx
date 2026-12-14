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
  nextNumber,
  number,
  setNumber,
  online,
}: {
  draft: Draft;
  customerName?: string;
  name: (
    productId: string | null,
    sourceSetId?: string | null,
  ) => string | undefined;
  nextNumber?: number;
  number?: number;
  setNumber: (number: number | undefined) => void;
  online: boolean;
}) {
  const english = draft.template === "ENGLISH_PICTURE";
  return (
    <section className="note-table" aria-labelledby="note-preview">
      <h2 id="note-preview">{t.preview}</h2>
      <dl>
        <dt>{ar.notePdf.customer}</dt>
        <dd>{customerName ?? t.choose}</dd>
        <dt>{ar.notePdf.date}</dt>
        <dd suppressHydrationWarning>{previewDate.format(new Date())}</dd>
        {nextNumber !== undefined && (
          <>
            <dt>{ar.notePdf.number}</dt>
            <dd>
              <NumberControl
                nextNumber={nextNumber}
                value={number}
                onChange={setNumber}
                disabled={!online}
              />
            </dd>
          </>
        )}
      </dl>
      <table>
        <thead>
          <tr>
            {[...ar.notePdf.headings]
              .reverse()
              .map((h, i) =>
                english && i === 3 ? ar.pictureNote.recipient : h,
              )
              .map((h) => (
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
              <td>
                <bdi>{name(l.productId, l.sourceSetId) ?? l.spokenText}</bdi>
              </td>
              <td>{l.quantity}</td>
              <td className={l.redRemark ? "red-remark" : undefined}>
                {english ? l.recipientName : l.remarks}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}
