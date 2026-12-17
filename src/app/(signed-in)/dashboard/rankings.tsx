"use client";
import { useState } from "react";
import Link from "@/app/brand/pending-link";
import { ar } from "@/lib/i18n";
import type { DashboardRank } from "@/server/reports/dashboard";
const t = ar.reports;
export function Rankings({
  customers,
  products,
  units,
  params,
}: {
  customers: DashboardRank[];
  products: DashboardRank[];
  units: number;
  params: string;
}) {
  const [tab, setTab] = useState("customers");
  return (
    <section className="owner-rankings">
      <div className="owner-switch rank-picker">
        {(["customers", "top"] as const).map((k) => (
          <button key={k} aria-pressed={tab === k} onClick={() => setTab(k)}>
            {t[k]}
          </button>
        ))}
      </div>
      {(
        [
          ["customers", customers, "customerId"],
          ["top", products, "productId"],
        ] as const
      ).map(([key, all, filter]) => {
        const rows = all.filter((row) => row.notes);
        return (
          <section
            key={key}
            className="owner-panel rank-panel"
            data-active={tab === key}
          >
            <h2>{t[key]}</h2>
            {rows.length ? (
              <div className="rank-scroll">
                <table>
                  <thead>
                    <tr>
                      {[t.rank, t.unitsShort, t.total, t.share, t.change].map(
                        (h) => (
                          <th key={h}>{h}</th>
                        ),
                      )}
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map((row) => (
                      <tr key={row.id}>
                        <th scope="row">
                          <Link
                            href={
                              "/archive?" + params + "&" + filter + "=" + row.id
                            }
                          >
                            <bdi>{row.name}</bdi>
                          </Link>
                          <small>
                            {key === "customers"
                              ? t.leadProduct + ": " + (row.leading ?? "—")
                              : t.served +
                                ": " +
                                row.customers.toLocaleString("ar-EG")}
                          </small>
                        </th>
                        <td>{row.units.toLocaleString("ar-EG")}</td>
                        <td>{row.notes.toLocaleString("ar-EG")}</td>
                        <td>
                          {(units ? row.units / units : 0).toLocaleString(
                            "ar-EG",
                            { style: "percent", maximumFractionDigits: 1 },
                          )}
                        </td>
                        <td>
                          <bdi>
                            {row.change.toLocaleString("ar-EG", {
                              signDisplay: "exceptZero",
                            })}
                          </bdi>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <p>{t.none}</p>
            )}
          </section>
        );
      })}
    </section>
  );
}
