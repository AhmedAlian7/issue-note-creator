import { appUrl } from "../../src/server/app-url";

// UTC minute ticks work through both Cairo clock changes. Only the application
// decides which report periods are due.
export const config = { schedule: "* * * * *" };

export default async function reportTimer() {
  const url = appUrl("/api/cron/reports");
  const secret = process.env.CRON_SECRET;
  if (url.protocol !== "https:" || !secret)
    throw new Error(
      "Report timer requires an HTTPS APP_BASE_URL and CRON_SECRET",
    );

  const response = await fetch(url, {
    method: "POST",
    headers: {
      Authorization: "Bearer " + secret,
      "X-Report-Timer": "minute",
    },
    redirect: "error",
    signal: AbortSignal.timeout(28_000),
  });
  if (!response.ok) throw new Error("Report timer HTTP " + response.status);
  const { ok, checkedAt, results } = await response.json();
  if (!ok || !Array.isArray(results))
    throw new Error("Invalid report response");
  if (results.length) {
    console.log(JSON.stringify({ checkedAt, results }));
    if (results.some((result) => result.status === "failed"))
      throw new Error("Scheduled report delivery failed");
  }
}
