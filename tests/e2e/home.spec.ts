import { expect, test } from "@playwright/test";
import { ar } from "@/lib/i18n";

test("shows the Arabic home page right-to-left on mobile", async ({ page }) => {
  await page.goto("/");

  await expect(page.locator("html")).toHaveAttribute("lang", "ar-EG");
  await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
  await expect(
    page.getByRole("heading", { level: 1, name: ar.appName }),
  ).toBeVisible();
  await expect(page.getByRole("main")).toHaveCSS("direction", "rtl");
});

test("brand and sign-in stay usable across the navigation breakpoint", async ({
  page,
}, info) => {
  await page.goto("/");
  await expect(page.getByRole("img", { name: ar.brandName })).toBeVisible();
  await expect(page.locator("main")).toHaveCSS(
    "background-color",
    "rgb(26, 26, 26)",
  );
  await page.goto("/login");
  await expect(page.getByLabel(ar.username)).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
  for (const width of [360, 390, 768, 832, 833, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await expect(page.locator(".sign-in-panel")).toHaveCSS(
      "background-color",
      "rgb(243, 237, 228)",
    );
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBe(width);
    if (width === 390 || width === 1440)
      await page.screenshot({
        path: info.outputPath("login-" + width + ".png"),
        scale: "css",
      });
  }
});
