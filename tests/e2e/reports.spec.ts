import "dotenv/config";
import { randomUUID } from "node:crypto";
import { test, expect } from "@playwright/test";
import { db } from "@/server/db";
import { hashPin } from "@/server/auth";
import { ar } from "@/lib/i18n";
import { cairoTime } from "@/server/reports/period";
const t = ar.reports;
test("owner saves a Cairo schedule and sends a report to MailHog", async ({
  page,
  request,
}) => {
  test.setTimeout(120000);
  const username = "09000000991",
    recipient = randomUUID() + "@example.test";
  const owner = await db.user.create({
    data: {
      username,
      name: "مالك",
      role: "OWNER",
      pinHash: await hashPin("12345"),
    },
  });
  await page.goto("/login");
  await page.getByLabel(ar.username).fill(username);
  await page.getByRole("button", { name: ar.loginContinue }).click();
  await page.getByLabel(ar.pin).fill("12345");
  await page.getByRole("button", { name: ar.login }).click();
  await page.waitForURL("**/dashboard");
  await page.goto("/admin/products");
  const search = page.getByRole("textbox", { name: ar.search });
  const origin = await page.evaluate(() => performance.timeOrigin);
  await search.fill("navigation-test");
  await page.getByRole("button", { name: ar.search }).click();
  await expect(page).toHaveURL(/q=navigation-test/);
  await expect(page.locator(".management-row")).toHaveCount(0);
  expect(await page.evaluate(() => performance.timeOrigin)).toBe(origin);
  await page.goBack();
  await expect(search).toHaveValue("");
  await page.goto("/settings");
  const cron = "/api/cron/reports";
  const authorization = "Bearer isolated-playwright-cron-secret";
  const tick = () =>
    request.post(cron, {
      headers: { authorization, "X-Report-Timer": "minute" },
    });
  // Warm the timer cache before the owner changes the schedule.
  const warmup = await tick();
  expect(warmup.status(), await warmup.text()).toBe(200);
  const daily = page.getByRole("group", { name: t.daily });
  const time = cairoTime(new Date());
  await daily.getByLabel(t.time).fill(time);
  await daily.getByLabel(t.recipients).fill(recipient);
  await daily.getByLabel(t.enabled).check();
  await page.getByLabel(t.skipEmpty).uncheck();
  await daily
    .locator("xpath=ancestor::form")
    .getByRole("button", { name: ar.save, exact: true })
    .click();
  await expect(
    page.getByRole("status").filter({ hasText: ar.saved }),
  ).toHaveText(ar.saved);
  await page.reload();
  await expect(daily.getByLabel(t.time)).toHaveValue(time);
  const saved = await db.setting.findUnique({
    where: { key: "reportSchedule" },
  });
  expect(saved?.value).toMatchObject({
    daily: { enabled: true, time, recipients: [recipient] },
  });
  expect((await (await tick()).json()).results).toContainEqual(
    expect.objectContaining({ type: "daily", status: "sent" }),
  );
  const backup = await request.get(cron, { headers: { authorization } });
  expect((await backup.json()).results).toContainEqual(
    expect.objectContaining({ type: "daily", status: "skipped" }),
  );
  await daily.getByRole("button", { name: t.test }).click();
  await expect(
    page.getByRole("status").filter({ hasText: t.tested }),
  ).toHaveText(t.tested, { timeout: 15000 });
  await expect
    .poll(async () => {
      const res = await request.get("http://127.0.0.1:8025/api/v2/search", {
        params: { kind: "to", query: recipient },
      });
      return (await res.json()).total;
    })
    .toBe(2);
  await page.getByRole("main").getByRole("link", { name: t.dashboard }).click();
  await page.waitForURL("**/dashboard", { timeout: 30000 });
  await expect(page.getByRole("heading", { name: t.summary })).toBeVisible();
  await expect(page.getByRole("heading", { name: t.ledger })).toBeVisible();
  await expect(page.getByText(t.slow, { exact: true })).toHaveCount(0);
  const customer = await db.customer.create({
    data: { nameAr: "عميل اختبار لوحة الصرف" },
  });
  const product = await db.product.create({
    data: { displayName: "كرسي اختبار لوحة الصرف" },
  });
  // PostgreSQL locks the lines as soon as a note is confirmed.
  async function issued(
    date: Date,
    number: number,
    quantity: number,
    supersedesId?: string,
  ) {
    const draft = await db.issueNote.create({
      data: {
        status: "DRAFT",
        date,
        createdById: owner.id,
        customerId: customer.id,
        ...(supersedesId ? { version: 2, supersedesId } : {}),
        lines: { create: { quantity, position: 1, productId: product.id } },
      },
    });
    return db.issueNote.update({
      where: { id: draft.id },
      data: { status: "CONFIRMED", number },
    });
  }
  const note = await issued(new Date("2018-04-12"), 800001, 7);
  await page.goto("/dashboard?from=2018-04-12&to=2018-04-12");
  await expect(page.locator(".metric-strip strong")).toHaveText([
    "٧",
    "١",
    "١",
    "٧",
  ]);
  await page
    .locator(".owner-insights")
    .getByRole("link", { name: new RegExp(customer.nameAr) })
    .click();
  await expect(page).toHaveURL(new RegExp("customerId=" + customer.id));
  await page.locator(".note-row").filter({ hasText: customer.nameAr }).click();
  await expect(page).toHaveURL(new RegExp(note.id));
  await page.goBack();
  await page.goBack();
  await expect(page).toHaveURL(/from=2018-04-12/);
  await page
    .locator(".owner-insights")
    .getByRole("link", { name: new RegExp(product.displayName) })
    .click();
  await expect(page).toHaveURL(new RegExp("productId=" + product.id));
  await expect(page.locator(".note-row")).toHaveCount(1);
  await page.goBack();
  await expect(page).toHaveURL(/dashboard\?from=2018-04-12/);
  await page.getByRole("button", { name: t.total, exact: true }).click();
  await page.getByText(t.viewData, { exact: true }).click();
  await expect(page.locator(".trend tbody tr").first()).toContainText("١");
  await expect(page.locator("main")).toBeVisible();
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  ).toBeTruthy();
  await page.goto("/dashboard?from=2018-04-13&to=2018-04-13");
  await expect(page.locator(".metric-strip strong")).toHaveText([
    "٠",
    "٠",
    "٠",
    "٠",
  ]);
  await expect(page.locator(".owner-insights a").first()).toHaveAttribute(
    "href",
    /from=2018-04-12/,
  );
  const base = {
    customerId: customer.id,
    createdById: owner.id,
    date: new Date("2018-04-20"),
  };
  const revised = await issued(base.date, note.number!, 9, note.id);
  await db.issueNote.create({
    data: {
      ...base,
      status: "VOIDED",
      number: 800002,
      voidReason: "إذن تجريبي ملغى",
    },
  });
  await db.issueNote.create({ data: { ...base, status: "DRAFT" } });
  for (let day = 1; day <= 10; day++) {
    await issued(new Date(Date.UTC(2018, 3, day)), 800010 + day, day);
  }
  await page.goto("/dashboard?from=2018-04-01&to=2018-04-30");
  await expect(page.locator(".metric-strip strong")).toHaveText([
    "٦٤",
    "١١",
    "١",
    "٥٫٨٢",
  ]);
  await expect(page.locator(".follow-up")).toContainText("إذن تجريبي ملغى");
  await page.locator(".trend-plot .recharts-surface").first().waitFor();
  await page.screenshot({
    path: test.info().outputPath("owner-dashboard.png"),
    fullPage: true,
  });
  await page
    .locator(".follow-up")
    .getByRole("link")
    .filter({ hasText: ar.notes.version })
    .click();
  await expect(page).toHaveURL(new RegExp(revised.id));
  await page.getByRole("link", { name: t.history }).click();
  await expect(page).toHaveURL(new RegExp(note.id));
  await page.goBack();
  await page.goBack();
  await expect(page.getByRole("button", { name: t.excel })).toBeVisible();
  for (const label of [t.csv, t.excel]) {
    const href = await page
      .getByRole("button", { name: label })
      .getAttribute("data-export-url");
    const file = await page.request.get(href!);
    expect(file.status()).toBe(200);
    expect(file.headers()["content-disposition"]).toContain("attachment");
    expect((await request.get(href!)).status()).toBe(401);
  }
});
