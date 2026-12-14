"use client";
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { useRouter } from "next/navigation";
import { ar } from "@/lib/i18n";
export type ChartDay = {
  day?: string;
  priorDay?: string;
  current?: number;
  previous?: number;
};
export default function ReportBars({ rows }: { rows: ChartDay[] }) {
  const router = useRouter();
  return (
    <ResponsiveContainer width="100%" height="100%">
      <BarChart data={rows} margin={{ top: 12, left: 0, right: 12, bottom: 0 }}>
        <CartesianGrid
          vertical={false}
          stroke="var(--border)"
          strokeDasharray="3 5"
        />
        <XAxis
          dataKey={(row: ChartDay) => (row.day ?? row.priorDay)?.slice(5)}
          tick={{ fontSize: 11 }}
          minTickGap={20}
        />
        <YAxis width={40} tick={{ fontSize: 11 }} />
        <Tooltip
          labelFormatter={(_, payload) => {
            const row = payload[0]?.payload as ChartDay | undefined;
            return [row?.day, row?.priorDay].filter(Boolean).join(" / ");
          }}
        />
        {(["current", "previous"] as const).map((key) => (
          <Bar
            key={key}
            dataKey={key}
            name={ar.reports[key]}
            fill={key === "current" ? "var(--graphite)" : "var(--border)"}
            maxBarSize={48}
            radius={[3, 3, 0, 0]}
            isAnimationActive={false}
            cursor="pointer"
            onClick={(row) => {
              const day =
                key === "current" ? row.payload.day : row.payload.priorDay;
              if (day) router.push("/archive?from=" + day + "&to=" + day);
            }}
          />
        ))}
      </BarChart>
    </ResponsiveContainer>
  );
}
