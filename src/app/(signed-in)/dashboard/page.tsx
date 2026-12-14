import { SetBreakdown } from "./set-breakdown";
import { noteTemplate } from "@/lib/inputs";
import Link from "@/app/brand/pending-link";
import { SearchForm } from "@/app/brand/search-form";
import { ar } from "@/lib/i18n";
import { guard } from "@/server/session";
import { loadDashboard, type DashboardRank } from "@/server/reports/dashboard";
import {
  preset,
  rangeSchema,
  cairoDay,
  daysIn,
  type Range,
} from "@/server/reports/period";
import { NoteList } from "../notes/note-list";
import { Chart } from "./charts";
import { Rankings } from "./rankings";
import { FeedRefresh } from "./feed-refresh";
import "./dashboard.css";
const t = ar.reports;
const number = new Intl.NumberFormat("ar-EG", { maximumFractionDigits: 2 });
const signed = new Intl.NumberFormat("ar-EG", {
  signDisplay: "exceptZero",
  maximumFractionDigits: 2,
});
const dayLabel = new Intl.DateTimeFormat("ar-EG", {
  day: "numeric",
  month: "short",
  year: "numeric",
  timeZone: "UTC",
});
function dates(range: Range) {
  const day = (d: string) => dayLabel.format(new Date(d));
  return range.from === range.to
    ? day(range.to)
    : day(range.from) + " — " + day(range.to);
}
function driver(rows: DashboardRank[]) {
  return rows.reduce<DashboardRank | undefined>(
    (best, row) =>
      Math.abs(row.change) > Math.abs(best?.change ?? 0) ? row : best,
    undefined,
  );
}
export default async function Dashboard({
  searchParams,
}: PageProps<"/dashboard">) {
  await guard("settings.manage");
  const q = await searchParams;
  const period =
    q.period === "today" || q.period === "month" ? q.period : "week";
  const explicit = q.from !== undefined || q.to !== undefined;
  const parsed = rangeSchema.safeParse(explicit ? q : preset(period));
  const selected = noteTemplate.optional().safeParse(q.template);
  if (!parsed.success || !selected.success)
    return (
      <main className="desk">
        <p role="alert">{ar.invalid}</p>
        <Link href="/dashboard">{ar.back}</Link>
      </main>
    );
  const range = parsed.data;
  const weekly = !explicit && period === "week";
  const template = selected.data;
  const suffix = template ? "&template=" + template : "";
  const d = await loadDashboard(range, weekly, template);
  const { report: r, last } = d;
  const currentDay = cairoDay(),
    live = range.from <= currentDay && range.to >= currentDay;
  const params = new URLSearchParams(range).toString() + suffix;
  const comparison = new URLSearchParams(last.range).toString() + suffix;
  const groups = [
    [t.customerDriver, driver(d.customers), "customerId"],
    [t.productDriver, driver(d.products), "productId"],
  ] as const;
  const metrics = [
    [t.units, r.units, last.units],
    [t.total, r.total, last.total],
    [t.served, r.customers.length, last.customers.length],
    [
      t.perNote,
      r.total ? r.units / r.total : 0,
      last.total ? last.units / last.total : 0,
    ],
  ] as const;
  const peak = r.days.reduce((a, b) => (a.units >= b.units ? a : b));
  return (
    <main className="desk owner-desk">
      {live && <FeedRefresh />}
      <header className="management-header">
        <div>
          <h1>{t.dashboard}</h1>
          <p>
            {dates(range)}{" "}
            {live && <span className="day-live">{t.ongoing}</span>}
          </p>
        </div>
        <Link className="action" href="/workspace">
          {ar.notes.newNote}
        </Link>
      </header>
      <div className="period-controls">
        <nav className="owner-switch" aria-label={t.dateRange}>
          {(["today", "week", "month"] as const).map((k) => (
            <Link
              key={k}
              aria-current={!explicit && period === k ? "page" : undefined}
              href={"/dashboard?period=" + k + suffix}
            >
              {t[k]}
            </Link>
          ))}
        </nav>
        <nav className="owner-switch" aria-label={ar.template}>
          {Object.entries({ "": ar.notes.all, ...ar.templates }).map(
            ([key, label]) => (
              <Link
                key={key}
                aria-current={key === (template ?? "") ? "page" : undefined}
                href={
                  "/dashboard?" +
                  (explicit ? new URLSearchParams(range) : "period=" + period) +
                  (key ? "&template=" + key : "")
                }
              >
                {label}
              </Link>
            ),
          )}
        </nav>
        <details open={explicit}>
          <summary>{t.custom}</summary>
          <SearchForm
            key={params}
            action="/dashboard"
            className="fields filter-grid"
          >
            <label>
              {template && (
                <input type="hidden" name="template" value={template} />
              )}
              {ar.notes.from}
              <input
                type="date"
                name="from"
                defaultValue={range.from}
                required
              />
            </label>
            <label>
              {ar.notes.to}
              <input type="date" name="to" defaultValue={range.to} required />
            </label>
          </SearchForm>
        </details>
      </div>
      <section className="owner-summary">
        <div className="section-heading">
          <h2>{t.summary}</h2>
          <span>
            {t.comparison} · {dates(last.range)}
          </span>
        </div>
        <div className="metric-strip">
          {metrics.map(([label, value, prior]) => (
            <div key={label}>
              <h3>{label}</h3>
              <Link
                href={"/archive?" + params}
                aria-label={label + " · " + ar.notes.archive}
              >
                <strong>{number.format(value)}</strong>
              </Link>
              <small>
                <bdi>{signed.format(value - prior)}</bdi>{" "}
                {prior
                  ? "(" + signed.format(((value - prior) / prior) * 100) + "٪)"
                  : t.noBaseline}
              </small>
            </div>
          ))}
        </div>
      </section>
      <section className="owner-insights">
        <h2>{t.drivers}</h2>
        {groups.some(([, row]) => row) ? (
          groups.map(
            ([label, row, key]) =>
              row && (
                <div key={key}>
                  <span>{label}</span>
                  <Link
                    href={
                      "/archive?" +
                      (row.notes ? params : comparison) +
                      "&" +
                      key +
                      "=" +
                      row.id
                    }
                  >
                    <bdi>{row.name}</bdi> ·{" "}
                    <bdi>{signed.format(row.change)}</bdi> {t.unitsShort}
                  </Link>
                  {row.notes > 0 && row.prior > 0 && (
                    <Link
                      className="prior-link"
                      href={"/archive?" + comparison + "&" + key + "=" + row.id}
                    >
                      {t.priorRecords}
                    </Link>
                  )}
                </div>
              ),
          )
        ) : (
          <p>{t.stable}</p>
        )}
      </section>
      <div className="owner-analysis">
        <Chart
          suffix={suffix}
          key={params + comparison}
          days={r.days}
          prior={last.days}
        />
        <section className="owner-panel follow-up">
          <h2>{t.followUp}</h2>
          {(
            [
              [t.backlog, d.drafts, "status=DRAFT" + suffix],
              [t.voids, d.voids, params + "&status=VOIDED"],
              [t.amendments, d.amendments, params + "&amended=1"],
            ] as const
          ).map(([label, queue, query]) => (
            <details key={label} open={queue.count > 0}>
              <summary>
                {label}
                <strong>{number.format(queue.count)}</strong>
              </summary>
              {queue.rows.map((row) => (
                <Link key={row.id} href={"/notes/" + row.id}>
                  <bdi>
                    {row.customer.nameAr} · {row.number ?? ar.notes.DRAFT}
                  </bdi>
                  <small>
                    {label === t.backlog
                      ? new Intl.RelativeTimeFormat("ar-EG", {
                          numeric: "auto",
                        }).format(
                          1 -
                            daysIn({
                              from: cairoDay(row.createdAt),
                              to: currentDay,
                            }),
                          "day",
                        )
                      : label === t.voids
                        ? row.voidReason
                        : ar.notes.version + " " + number.format(row.version)}
                  </small>
                </Link>
              ))}
              {queue.count > queue.rows.length && (
                <Link href={"/archive?" + query}>
                  {ar.notes.archive} · {number.format(queue.count)}
                </Link>
              )}
            </details>
          ))}
          {!(d.drafts.count + d.voids.count + d.amendments.count) && (
            <p>{t.clearQueue}</p>
          )}
        </section>
      </div>
      {peak.units > 0 && (
        <div className="owner-peak">
          <span>{t.peak}</span>
          <Link
            href={"/archive?from=" + peak.name + "&to=" + peak.name + suffix}
          >
            {dates({ from: peak.name, to: peak.name })} ·{" "}
            {number.format(peak.units)} {t.unitsShort}
          </Link>
          <span>
            {t.average} · {number.format(r.average)}
          </span>
        </div>
      )}
      <Rankings
        customers={d.customers}
        products={d.products}
        units={r.units}
        params={params}
      />
      <section className="owner-panel">
        <div className="section-heading">
          <h2>{t.ledger}</h2>
          <Link
            className="shortcut-link"
            href={"/archive?" + params + "&status=ALL"}
          >
            {ar.notes.archive}
          </Link>
        </div>
        <NoteList
          rows={d.ledger.map((n) => ({
            ...n,
            dispatch: {
              keeper: n.creator.name,
              units: n.lines.reduce((sum, line) => sum + line.quantity, 0),
            },
          }))}
          archiveQuery={params + "&status=ALL"}
          empty={t.none}
        />
      </section>
      {r && <SetBreakdown notes={r.notes} />}
      <nav className="tools report-exports" aria-label={t.exports}>
        {(["csv", "xlsx"] as const).map((f) => (
          <a
            className="shortcut-link"
            key={f}
            href={
              "/api/reports/export?" +
              params +
              (weekly ? "&period=week" : "") +
              "&format=" +
              f
            }
          >
            {f === "csv" ? t.csv : t.excel}
          </a>
        ))}
      </nav>
    </main>
  );
}
