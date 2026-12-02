"use client";
import { useEffect } from "react";
import { useRouter } from "next/navigation";
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
} from "recharts";
import { ar } from "@/lib/i18n";
import type { Bucket } from "@/server/reports/aggregate";
export function FeedRefresh() {
  const router = useRouter();
  useEffect(() => {
    const timer = setInterval(() => {
      if (!document.hidden) router.refresh();
    }, 15000);
    return () => clearInterval(timer);
  }, [router]);
  return null;
}
export function Chart({ title, rows }: { title: string; rows: Bucket[] }) {
  return (
    <section className="report-panel">
      <h2>{title}</h2>
      {rows.some((r) => r.units) ? (
        <>
          <div dir="ltr" aria-hidden="true" style={{ height: 220 }}>
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                accessibilityLayer={false}
                data={rows}
                margin={{ left: 8, right: 0, bottom: 12 }}
              >
                <XAxis dataKey="name" reversed tick={{ fontSize: 11 }} />
                <YAxis orientation="right" width={44} />
                <Tooltip />
                <Bar
                  dataKey="units"
                  name={ar.reports.units}
                  fill="var(--graphite)"
                  radius={[4, 4, 0, 0]}
                  isAnimationActive={false}
                />
              </BarChart>
            </ResponsiveContainer>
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
