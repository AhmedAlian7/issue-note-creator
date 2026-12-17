import { afterEach, expect, it, vi } from "vitest";
import { defaultSchedule } from "@/lib/report-config";
import { db } from "@/server/db";
import { authorizedCron } from "@/server/reports/cron-auth";
import { runDueReports, shouldCheckReports } from "@/server/reports/schedule";
import { scheduledDay } from "@/server/reports/period";
import reportTimer, { config } from "../../netlify/functions/report-timer";

const sendMail = vi.hoisted(() => vi.fn(async () => ({ rejected: [] })));
vi.mock("@/server/reports/mailer", () => ({ sendMail }));

const periods = [
  "2026-11-20/2026-11-20",
  "2026-11-01/2026-11-02",
  "2026-12-03/2026-12-09",
  "2026-12-10/2026-12-16",
];
afterEach(async () => {
  await db.reportLog.deleteMany({ where: { period: { in: periods } } });
  await db.setting.deleteMany({ where: { key: "reportSchedule" } });
  sendMail.mockClear();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

it("calls the protected endpoint every minute and surfaces HTTP failures", async () => {
  expect(config.schedule).toBe("* * * * *");
  vi.stubEnv("APP_BASE_URL", "https://example.test/");
  vi.stubEnv("CRON_SECRET", "timer-secret");
  const request = vi
    .fn()
    .mockResolvedValueOnce(Response.json({ ok: true, results: [] }))
    .mockResolvedValueOnce(new Response(null, { status: 401 }));
  vi.stubGlobal("fetch", request);
  await reportTimer();
  expect(request).toHaveBeenCalledWith(
    new URL("https://example.test/api/cron/reports"),
    expect.objectContaining({
      method: "POST",
      headers: {
        Authorization: "Bearer timer-secret",
        "X-Report-Timer": "minute",
      },
      redirect: "error",
    }),
  );
  await expect(reportTimer()).rejects.toThrow("401");
  vi.stubEnv("CRON_SECRET", "");
  await expect(reportTimer()).rejects.toThrow("CRON_SECRET");
  expect(request).toHaveBeenCalledTimes(2);
});

it.each(["2026-07-09T02:17:00Z", "2026-12-17T03:17:00Z"])(
  "honors a custom 05:17 Cairo time at %s and catches a missed minute",
  (iso) => {
    const now = new Date(iso);
    const before = new Date(+now - 1);
    const weekly = { ...defaultSchedule.weekly, time: "05:17" };
    const schedule = { ...defaultSchedule, weekly };
    expect(shouldCheckReports(before, [weekly.time])).toBe(false);
    expect(shouldCheckReports(now, [weekly.time])).toBe(true);
    expect(shouldCheckReports(new Date(+now + 60_000), [weekly.time])).toBe(
      true,
    );
    expect(shouldCheckReports(new Date(+now + 13 * 60_000), [])).toBe(true);
    expect(scheduledDay("weekly", schedule, before)).not.toBe(iso.slice(0, 10));
    expect(scheduledDay("weekly", schedule, now)).toBe(iso.slice(0, 10));
  },
);

it("sends the Thursday report at 05:00 Cairo once, even with a 09:04 fallback", async () => {
  vi.stubEnv("APP_BASE_URL", "https://example.test");
  await db.setting.create({
    data: {
      key: "reportSchedule",
      value: {
        ...defaultSchedule,
        skipEmpty: false,
        weekly: {
          ...defaultSchedule.weekly,
          enabled: true,
          recipients: ["owner@example.test"],
        },
      },
    },
  });
  await db.reportLog.create({
    data: { type: "weekly", period: periods[2], status: "sent" },
  });
  await runDueReports(new Date("2026-12-17T02:59:59Z"));
  expect(sendMail).not.toHaveBeenCalled();
  const results = await runDueReports(new Date("2026-12-17T03:00:00Z"));
  expect(results).toContainEqual({
    type: "weekly",
    period: "2026-12-17",
    status: "sent",
  });
  await runDueReports(new Date("2026-12-17T07:04:00Z"));
  expect(sendMail).toHaveBeenCalledTimes(1);
  expect(sendMail).toHaveBeenCalledWith(
    expect.objectContaining({
      subject: expect.stringContaining("2026-12-10 — 2026-12-16"),
    }),
  );
});

it("requires a matching bearer secret", () => {
  vi.stubEnv("CRON_SECRET", "cron-secret");
  expect(
    authorizedCron(new Headers({ authorization: "Bearer cron-secret" })),
  ).toBe(true);
  expect(authorizedCron(new Headers({ authorization: "Bearer wrong" }))).toBe(
    false,
  );
  expect(authorizedCron(new Headers())).toBe(false);
  vi.stubEnv("CRON_SECRET", "");
  expect(
    authorizedCron(new Headers({ authorization: "Bearer cron-secret" })),
  ).toBe(false);
});

it("sends each due period once and retries a stored failure with the same range", async () => {
  const schedule = {
    ...defaultSchedule,
    skipEmpty: false,
    daily: {
      ...defaultSchedule.daily,
      enabled: true,
      recipients: ["owner@example.test"],
    },
  };
  await db.setting.create({
    data: { key: "reportSchedule", value: schedule },
  });
  await db.reportLog.create({
    data: {
      type: "daily",
      period: periods[1],
      status: "failed",
      updatedAt: new Date("2026-11-01T00:00:00Z"),
    },
  });
  const now = new Date("2026-11-20T20:05:00Z");
  const first = await runDueReports(now);
  expect(first.find((row) => row.type === "daily")?.status).toBe("sent");
  expect(first.find((row) => row.period === periods[1])?.status).toBe("sent");
  expect(sendMail).toHaveBeenCalledTimes(2);
  const second = await runDueReports(now);
  expect(second.find((row) => row.type === "daily")?.status).toBe("skipped");
  expect(sendMail).toHaveBeenCalledTimes(2);
  const stored = await db.reportLog.findUniqueOrThrow({
    where: { type_period: { type: "daily", period: periods[1] } },
  });
  expect(stored.status).toBe("sent");
  expect(stored.sentAt).not.toBeNull();
});
