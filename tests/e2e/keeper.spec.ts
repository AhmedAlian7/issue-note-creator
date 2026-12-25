import "dotenv/config";
import { randomInt } from "node:crypto";
import { expect, test } from "@playwright/test";
import { ar } from "@/lib/i18n";
import { db } from "@/server/db";
import { hashPin } from "@/server/auth";
test("keeper reaches the responsive intake and cannot access admin pages", async ({
  page,
}, info) => {
  const username = "09" + randomInt(100000000, 999999999);
  const user = await db.user.create({
    data: {
      name: "أمين اختبار",
      role: "KEEPER",
      username,
      pinHash: await hashPin("01234"),
    },
  });
  try {
    await page.goto("/login");
    await page.getByLabel(ar.username).fill(username);
    await page.getByRole("button", { name: ar.loginContinue }).click();
    await page.getByLabel(ar.pin).fill("01234");
    await page.getByRole("button", { name: ar.login }).click();
    await page.getByRole("button", { name: ar.flow.skip }).click();
    await expect(page.locator(".brand-sidebar")).toHaveCSS(
      "background-color",
      "rgb(26, 26, 26)",
    );
    await expect(page.locator("body")).toHaveCSS(
      "background-color",
      "rgb(243, 237, 228)",
    );
    const profile = page.viewportSize()!;
    const mic = page.getByRole("button", { name: ar.voice.start });
    for (const width of [320, 360, 390, 768, 832, 833, 1024, 1440]) {
      await page.setViewportSize({ width, height: 900 });
      await expect(mic).toBeVisible();
      expect((await mic.boundingBox())!.height).toBeGreaterThanOrEqual(48);
      await expect
        .poll(() => page.evaluate(() => document.documentElement.scrollWidth))
        .toBe(width);
      if (width === 390 || width === 1440) {
        await page.screenshot({
          path: info.outputPath("intake-" + width + ".png"),
        });
      }
    }
    await page.setViewportSize(profile);
    await page.goto("/voice");
    await expect(mic).toBeVisible();
    const menu = page.locator(".brand-mobile-nav summary");
    if (await menu.isVisible()) {
      await menu.click();
      await page.keyboard.press("Escape");
      await expect(menu).toBeFocused();
      await expect(page.locator(".brand-mobile-nav nav")).toBeHidden();
      await menu.click();
    }
    const navigation = page.getByRole("navigation", {
      name: ar.navigation.menu,
    });
    await expect(
      navigation.getByRole("link", { name: ar.workspace }),
    ).toHaveAttribute("aria-current", "page");
    await expect(
      navigation.getByRole("link", { name: ar.addProduct }),
    ).toBeVisible();
    await expect(navigation.getByRole("link", { name: ar.users })).toHaveCount(
      0,
    );
    await navigation.getByRole("link", { name: ar.notes.archive }).click();
    await page.waitForURL("**/archive");
    await expect(
      page.getByRole("heading", { name: ar.notes.archive }),
    ).toBeVisible();
    const search = page.getByRole("textbox", { name: ar.notes.search });
    await search.fill("navigation-test");
    await expect(page).toHaveURL(/q=navigation-test/);
    const origin = await page.evaluate(() => performance.timeOrigin);
    await page.getByRole("link", { name: ar.issueUi.clearFilters }).click();
    await expect(page).toHaveURL(/\/archive$/);
    await expect(search).toHaveValue("");
    expect(await page.evaluate(() => performance.timeOrigin)).toBe(origin);
    await page.goBack();
    await expect(search).toHaveValue("navigation-test");
    for (const path of [
      "/admin/products",
      "/admin/customers",
      "/admin/users",
      "/admin/telegram",
      "/admin/telegram/quality",
      "/settings",
    ]) {
      await page.goto(path);
      await expect(page).toHaveURL(/\/workspace$/);
    }
    const cookie = (await page.context().cookies()).find(
      (c) => c.name === "__Host-warehouse",
    );
    expect(cookie).toMatchObject({
      httpOnly: true,
      secure: true,
      sameSite: "Strict",
    });
  } finally {
    await db.auditLog.deleteMany({ where: { userId: user.id } });
    await db.user.delete({ where: { id: user.id } });
  }
});
