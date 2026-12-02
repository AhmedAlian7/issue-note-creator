"use client";

import {
  Bar,
  BarChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { ar } from "@/lib/i18n";
import type { Bucket } from "@/server/reports/aggregate";

export default function ReportBars({ rows }: { rows: Bucket[] }) {
  return (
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
  );
}
