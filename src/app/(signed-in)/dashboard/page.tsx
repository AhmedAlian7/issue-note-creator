import { SetBreakdown } from "./set-breakdown";
import Link from "@/app/brand/pending-link";
import { SearchForm } from "@/app/brand/search-form";
import { ar } from "@/lib/i18n";
import { guard } from "@/server/session";
import { countIssued, loadReport } from "@/server/reports";
import { preset, rangeSchema } from "@/server/reports/period";
import { db } from "@/server/db";
import { NoteList } from "../notes/note-list";
import { Chart } from "./charts";
import { FeedRefresh } from "./feed-refresh";
const t = ar.reports;
const count = new Intl.NumberFormat("ar-EG", { maximumFractionDigits: 2 });

export default async function Dashboard({
  searchParams,
}: PageProps<"/dashboard">) {
  await guard("settings.manage");
  const q = await searchParams;
  const trends =
    q.view === "reports" || q.from !== undefined || q.to !== undefined;
  const range = rangeSchema.safeParse(
    q.from !== undefined || q.to !== undefined ? q : preset("today"),
  );
  if (!range.success)
    return (
      <main className="desk">
        <p>{ar.invalid}</p>
        <Link href="/dashboard">{ar.back}</Link>
      </main>
    );
  const [r, total, feed] = await Promise.all([
    trends ? loadReport(range.data) : null,
    trends ? 0 : countIssued(range.data),
    trends
      ? []
      : db.issueNote.findMany({
          take: 10,
          orderBy: [{ updatedAt: "desc" }, { id: "desc" }],
          select: {
            id: true,
            number: true,
            status: true,
            successor: { select: { status: true } },
            pdfPath: true,
            pdf: { select: { byteSize: true } },
            date: true,
            source: true,
            customer: { select: { nameAr: true } },
          },
        }),
  ]);
  const params = new URLSearchParams(range.data).toString();
  return (
    <main className="desk report-desk">
      <header className="management-header">
        <div>
          <h1>{trends ? t.dashboard : t.overview}</h1>
          <p>
            <bdi>{range.data.from}</bdi>{" "}
            {range.data.to !== range.data.from && (
              <>
                – <bdi>{range.data.to}</bdi>
              </>
            )}
          </p>
        </div>
        <Link className="action" href="/workspace">
          {ar.notes.newNote}
        </Link>
      </header>
      <nav className="tools report-tabs" aria-label={t.dashboard}>
        <Link
          className="shortcut-link"
          aria-current={!trends ? "page" : undefined}
          href="/dashboard"
        >
          {t.overview}
        </Link>
        <Link
          className="shortcut-link"
          aria-current={trends ? "page" : undefined}
          href="/dashboard?view=reports"
        >
          {t.trends}
        </Link>
      </nav>
      {!trends && (
        <section className="dispatch-feed">
          <FeedRefresh />
          <div className="section-heading">
            <div>
              <h2>{t.feed}</h2>
              <p>
                {t.issuedToday}{" "}
                <bdi className="dispatch-total">{count.format(total)}</bdi>
              </p>
            </div>
            <Link className="shortcut-link" href={"/archive?" + params}>
              {ar.notes.archive}
            </Link>
          </div>
          <NoteList rows={feed} archiveQuery={params} />
        </section>
      )}
      {r && (
        <>
          <nav className="tools report-periods" aria-label={t.dateRange}>
            {(["today", "week", "month"] as const).map((k) => (
              <Link
                className="shortcut-link"
                key={k}
                href={"/dashboard?" + new URLSearchParams(preset(k))}
              >
                {t[k]}
              </Link>
            ))}
          </nav>
          <details>
            <summary>{t.custom}</summary>
            <SearchForm
              key={params}
              action="/dashboard"
              className="fields filter-grid"
            >
              <label>
                {ar.notes.from}
                <input
                  required
                  type="date"
                  name="from"
                  defaultValue={range.data.from}
                />
              </label>
              <label>
                {ar.notes.to}
                <input
                  required
                  type="date"
                  name="to"
                  defaultValue={range.data.to}
                />
              </label>
            </SearchForm>
          </details>
          <div className="report-grid">
            {[
              [t.total, r.total],
              [t.units, r.units],
              [t.average, r.average],
            ].map(([label, value]) => (
              <section key={label} className="report-panel">
                <h2>{label}</h2>
                <strong className="kpi">
                  <bdi>{count.format(Number(value))}</bdi>
                </strong>
              </section>
            ))}
          </div>
          <p className="report-comparison">
            {t.comparison} (<bdi>{r.previous.range.from}</bdi> –{" "}
            <bdi>{r.previous.range.to}</bdi>) {t.total}{" "}
            <bdi>{count.format(r.delta.total)}</bdi> {t.units}{" "}
            <bdi>{count.format(r.delta.units)}</bdi>
          </p>
        </>
      )}
      {r && <SetBreakdown notes={r.notes} />}
      <nav className="tools report-exports" aria-label={t.exports}>
        {(["csv", "xlsx"] as const).map((f) => (
          <a
            className="shortcut-link"
            key={f}
            href={"/api/reports/export?" + params + "&format=" + f}
          >
            {f === "csv" ? t.csv : t.excel}
          </a>
        ))}
      </nav>
      {r && (
        <>
          <div className="report-grid charts">
            {(
              [
                [t.days, r.days],
                [t.top, r.top],
                [t.customers, r.customers],
              ] as const
            ).map(([title, rows]) => (
              <Chart key={title} title={title} rows={rows} />
            ))}
          </div>
          <section className="report-panel">
            <h2>{t.slow}</h2>
            <ol>
              {r.slow.map((b, i) => (
                <li key={i}>
                  <bdi>{b.name}</bdi> <bdi>{count.format(b.units)}</bdi>
                </li>
              ))}
            </ol>
          </section>
        </>
      )}
    </main>
  );
}
