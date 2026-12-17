"use client";
import { useState } from "react";
import Link from "@/app/brand/pending-link";
import { ar } from "@/lib/i18n";
import type { summarize } from "@/server/reports/aggregate";
import { ReportPlot } from "./report-plot";
const t = ar.reports;
type Days = ReturnType<typeof summarize>["days"];
export function Chart({ days, prior }: { days: Days; prior: Days }) {
  const [metric, setMetric] = useState<"units" | "notes">("units");
  const length = Math.max(days.length, prior.length);
  const [offset, setOffset] = useState(Math.max(0, length - 31));
  const rows = Array.from(
    { length: Math.min(31, length - offset) },
    (_, i) => ({
      day: days[offset + i]?.name,
      priorDay: prior[offset + i]?.name,
      current: days[offset + i]?.[metric],
      previous: prior[offset + i]?.[metric],
    }),
  );
  return (
    <section className="owner-panel trend">
      <div className="section-heading">
        <h2>{t.movement}</h2>
        <div className="owner-switch">
          {(["units", "notes"] as const).map((k) => (
            <button
              key={k}
              type="button"
              aria-pressed={metric === k}
              onClick={() => setMetric(k)}
            >
              {k === "units" ? t.unitsShort : t.total}
            </button>
          ))}
        </div>
      </div>
      <div className="chart-key">
        <span>{t.current}</span>
        <span>{t.previous}</span>
      </div>
      <div dir="ltr" className="trend-plot">
        <ReportPlot rows={rows} />
      </div>
      {length > 31 && (
        <div className="tools">
          <button
            disabled={!offset}
            onClick={() => setOffset(Math.max(0, offset - 31))}
          >
            {t.older}
          </button>
          <button
            disabled={offset + 31 >= length}
            onClick={() => setOffset(Math.min(length - 31, offset + 31))}
          >
            {t.newer}
          </button>
        </div>
      )}
      <details>
        <summary>{t.viewData}</summary>
        <table>
          <thead>
            <tr>
              <th>{t.current}</th>
              <th>{metric === "units" ? t.units : t.total}</th>
              <th>{t.previous}</th>
              <th>{metric === "units" ? t.units : t.total}</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row, i) => (
              <tr key={i}>
                {(
                  [
                    ["day", "current"],
                    ["priorDay", "previous"],
                  ] as const
                ).map(([d, v]) => (
                  <DayCells key={d} day={row[d]} value={row[v]} />
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </section>
  );
}
function DayCells({ day, value }: { day?: string; value?: number }) {
  return (
    <>
      <td>
        {day && (
          <Link href={"/archive?from=" + day + "&to=" + day}>
            <bdi>{day}</bdi>
          </Link>
        )}
      </td>
      <td>{value?.toLocaleString("ar-EG") ?? "—"}</td>
    </>
  );
}
