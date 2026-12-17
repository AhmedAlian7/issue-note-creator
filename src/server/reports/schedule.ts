import { frequencies, type Frequency } from "@/lib/report-config";
import { getSchedule } from "../settings";
import { failedReports, retryReport, sendReport } from "./delivery";
import { cairoTime, scheduledDay } from "./period";

export type ReportRun = {
  type: Frequency;
  period?: string;
  status: "sent" | "skipped" | "failed" | "disabled";
  error?: string;
};

// Give a missed tick another chance the next minute. The half-hourly sweep
// catches longer outages, skipped DST times and pending confirmation emails.
export function shouldCheckReports(now: Date, times: string[]) {
  return (
    now.getUTCMinutes() % 30 === 0 ||
    times.includes(cairoTime(now)) ||
    times.includes(cairoTime(new Date(now.getTime() - 60_000)))
  );
}

// ReportLog makes overlapping timers and manual invocations idempotent.
export async function runDueReports(now = new Date()): Promise<ReportRun[]> {
  const schedule = await getSchedule();
  const results: ReportRun[] = [];
  for (const type of frequencies) {
    if (!schedule[type].enabled) {
      results.push({ type, status: "disabled" });
      continue;
    }
    const period = scheduledDay(type, schedule, now);
    try {
      const status = await sendReport(
        type,
        new Date(period + "T12:00:00Z"),
      );
      results.push({ type, period, status });
    } catch (error) {
      results.push({
        type,
        period,
        status: "failed",
        error: error instanceof Error ? error.message : String(error),
      });
    }
  }
  for (const row of await failedReports()) {
    if (row.status !== "failed") continue;
    if (Date.now() - row.updatedAt.getTime() < 600000) continue;
    if (!frequencies.includes(row.type as Frequency)) continue;
    try {
      const status = await retryReport(row.type as Frequency, row.period);
      results.push({ type: row.type as Frequency, period: row.period, status });
    } catch (error) {
      results.push({
        type: row.type as Frequency,
        period: row.period,
        status: "failed",
        error: error instanceof Error ? error.message : String(error),
      });
    }
    if (results.filter((r) => r.status === "failed").length >= 5) break;
  }
  return results;
}
