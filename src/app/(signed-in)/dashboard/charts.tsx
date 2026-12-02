import { ar } from "@/lib/i18n";
import type { Bucket } from "@/server/reports/aggregate";
import { ReportPlot } from "./report-plot";
export function Chart({ title, rows }: { title: string; rows: Bucket[] }) {
  return (
    <section className="report-panel">
      <h2>{title}</h2>
      {rows.some((r) => r.units) ? (
        <>
          <div dir="ltr" aria-hidden="true" style={{ height: 220 }}>
            <ReportPlot rows={rows} />
          </div>
          <details>
            <summary>{ar.reports.viewData}</summary>
            <table>
              <caption className="sr-only">{title}</caption>
              <thead>
                <tr>
                  <th scope="col">{title}</th>
                  <th scope="col">{ar.reports.units}</th>
                  <th scope="col">{ar.reports.total}</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((b, i) => (
                  <tr key={i}>
                    <th scope="row">
                      <bdi>{b.name}</bdi>
                    </th>
                    <td>
                      <bdi>{b.units}</bdi>
                    </td>
                    <td>
                      <bdi>{b.notes}</bdi>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </details>
        </>
      ) : (
        <p>{ar.reports.none}</p>
      )}
    </section>
  );
}
