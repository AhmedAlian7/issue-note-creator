import "dotenv/config";
import { test, expect } from "@playwright/test";
import { db } from "@/server/db";
import { hashPin } from "@/server/auth";
import { ar } from "@/lib/i18n";
import { projectUpdate } from "@/server/telegram/update";
import { handleUpdate } from "@/server/telegram/handler";
import { FakeTelegramApi } from "../fakes/telegram";
test("admin generates a one-time link and revokes keeper access", async ({
  page,
}) => {
  test.setTimeout(120000);
  const username = "09000000982";
  await db.user.create({
    data: {
      username,
      name: "مدير تيليجرام",
      role: "ADMIN",
      pinHash: await hashPin("12345"),
    },
  });
  const keeper = await db.user.create({
    data: { username: "09000000983", name: "أمين تيليجرام", role: "KEEPER" },
  });
  await page.goto("/login");
  await page.getByLabel(ar.username).fill(username);
  await page.getByRole("button", { name: ar.loginContinue }).click();
  await page.getByLabel(ar.pin).fill("12345");
  await page.getByRole("button", { name: ar.login }).click();
  await page.waitForURL("**/workspace");
  const navigation = page.getByRole("link", { name: ar.telegram.title });
  if (!(await navigation.isVisible()))
    await page.locator(".brand-mobile-nav summary").click();
  await navigation.click();
  await page.getByLabel(ar.telegram.choose).selectOption(keeper.id);
  await page.getByRole("button", { name: ar.telegram.generate }).click();
  const issued = page.getByRole("link", { name: /https:\/\/t\.me\// });
  await expect(issued).toBeVisible();
  const token = new URL((await issued.getAttribute("href"))!).searchParams.get(
    "start",
  );
  const api = new FakeTelegramApi();
  const update = (text: string) =>
    projectUpdate({
      update_id: 1,
      message: {
        from: { id: 12345 },
        chat: { id: 12345, type: "private" },
        text,
      },
    })!;
  await handleUpdate(update("/start " + token), api);
  expect(api.messages.at(-1)?.text).toBe(ar.telegram.welcome(keeper.name));
  await page.reload();
  await expect(issued).toHaveCount(0);
  const row = page.getByRole("listitem").filter({ hasText: keeper.name });
  await row.getByRole("button", { name: ar.telegram.revoke }).click();
  await expect(row).toContainText(ar.telegram.revoked);
  await handleUpdate(update("/help"), api);
  expect(api.messages.at(-1)?.text).toBe(ar.telegram.denied);
});
