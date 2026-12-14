import Link from "@/app/brand/pending-link";
import { ar } from "@/lib/i18n";
import { hasPdf } from "@/server/pdf-storage";
import { archiveStatus, type listNotes } from "@/server/notes";
const t = ar.notes;
type ArchiveRow = Awaited<ReturnType<typeof listNotes>>[number];
type NoteRow = Pick<
  ArchiveRow,
  "id" | "number" | "status" | "successor" | "pdfPath" | "pdf" | "date"
> &
  Partial<Pick<ArchiveRow, "template" | "_count" | "source" | "version">> & {
    dispatch?: { keeper: string; units: number };
    customer: Pick<ArchiveRow["customer"], "nameAr">;
  };

export function NoteList({
  rows,
  archiveQuery,
  empty = ar.empty,
}: {
  rows: NoteRow[];
  archiveQuery?: string;
  empty?: string;
}) {
  const suffix = archiveQuery
    ? "?" + new URLSearchParams({ archiveQuery })
    : "";
  return rows.length ? (
    <ul className="note-ledger">
      {rows.map((n) => {
        const status = archiveStatus(n);
        const date = n.date.toISOString().slice(0, 10);
        return (
          <li className="note-ledger-entry" key={n.id}>
            <Link className="note-row" href={"/notes/" + n.id + suffix}>
              <strong className="note-row-number">
                <bdi>{n.number ?? t.DRAFT}</bdi>
              </strong>
              <strong className="note-row-customer">
                <bdi>{n.customer.nameAr}</bdi>
              </strong>
              {archiveQuery !== undefined && n.template && (
                <span className="note-row-template">
                  {ar.templates[n.template]}
                </span>
              )}
              <span className="note-state" data-state={status}>
                {t[status]}
              </span>
              <time className="note-row-date" dateTime={date}>
                <bdi>{date}</bdi>
              </time>
              {(n._count || n.version || n.source === "TELEGRAM") && (
                <span className="note-row-meta">
                  {n.dispatch && (
                    <>
                      <span>{n.dispatch.keeper}</span>
                      <span>
                        {ar.reports.unitsShort}{" "}
                        {n.dispatch.units.toLocaleString("ar-EG")}
                      </span>
                      {n.source === "WEB" && <span>{ar.reports.web}</span>}
                    </>
                  )}
                  {n._count && (
                    <span>
                      {t.items} {n._count.lines}
                    </span>
                  )}
                  {n.version && (
                    <span>
                      {t.version} {n.version}
                    </span>
                  )}
                  {n.source === "TELEGRAM" && <span>{ar.telegram.title}</span>}
                </span>
              )}
            </Link>
            {hasPdf(n) && (
              <a className="shortcut-link" href={"/api/notes/" + n.id + "/pdf"}>
                {t.open}
              </a>
            )}
          </li>
        );
      })}
    </ul>
  ) : (
    <p>{empty}</p>
  );
}
