import { test, expect } from "@playwright/test";
import { ar } from "@/lib/i18n";
import { db } from "@/server/db";
import { hashPin } from "@/server/auth";
import sharp from "sharp";
const t = ar.images;
test("creating a product prepares large and small pictures and retries only unfinished uploads", async ({
  page,
}) => {
  const username = "creation_admin";
  await db.user.create({
    data: {
      username,
      name: "Creator",
      role: "ADMIN",
      pinHash: await hashPin("12345"),
    },
  });
  await page.goto("/login");
  await page.getByLabel(ar.username).fill(username);
  await page.getByRole("button", { name: ar.loginContinue }).click();
  await page.getByLabel(ar.pin).fill("12345");
  await page.getByRole("button", { name: ar.login }).click();
  await page.waitForURL("**/admin/products");
  await page.getByRole("link", { name: ar.catalogs.ENGLISH_PICTURE }).click();
  const add = page
    .locator("details.add")
    .filter({ has: page.locator('[name="nameEn"]') })
    .first();
  await add.locator("summary").click();
  await expect(page.locator('[name="pictureFileName"]')).toHaveCount(0);
  await add.locator('[name="nameAr"]').fill("كرسي مصور جديد");
  const nameEn = "New photo chair";
  await add.locator('[name="nameEn"]').fill(nameEn);
  const input = add.locator('input[type="file"]');
  const png = (width: number, height: number) =>
    sharp({
      create: {
        width,
        height,
        channels: 4,
        background: { r: 20, g: 30, b: 80, alpha: 0.5 },
      },
    })
      .png({ compressionLevel: 0 })
      .toBuffer();
  const large = await png(3500, 900);
  expect(large.length).toBeGreaterThan(10 * 1024 * 1024);
  await input.setInputFiles([
    { name: "big.png", mimeType: "image/png", buffer: large },
    { name: "small.png", mimeType: "image/png", buffer: await png(120, 60) },
  ]);
  await expect(add.locator("img")).toHaveCount(2);
  await expect(add.getByText(t.low)).toBeVisible();
  await expect(add.getByLabel(ar.needsPicture)).toBeDisabled();
  await add
    .locator(".picture-item")
    .last()
    .getByRole("button", { name: t.earlier })
    .click();
  await expect(add.locator(".picture-item").first()).toContainText("120 × 60");
  expect(await db.product.count({ where: { nameEn } })).toBe(0);
  let attempts = 0;
  await page.route("**/images/sign", (route) =>
    ++attempts === 2
      ? route.fulfill({ status: 503, json: { error: t.failure } })
      : route.continue(),
  );
  const save = add.getByRole("button", { name: ar.save, exact: true });
  await save.click();
  await expect(add.locator("output")).toContainText(t.retry);
  await expect(add.locator("img")).toHaveCount(1);
  await save.click();
  await expect(add.locator("output")).toHaveText(ar.saved);
  await expect(add.locator("img")).toHaveCount(0);
  expect(attempts).toBe(3);
  const products = await db.product.findMany({
    where: { nameEn },
    include: { images: { orderBy: { position: "asc" } } },
  });
  expect(products).toHaveLength(1);
  expect(products[0].needsPicture).toBe(false);
  expect(products[0].images).toMatchObject([
    { width: 120, height: 60, position: 1 },
    { width: 3200, hasAlpha: true, position: 2 },
  ]);
  await page.reload();
  const row = page.locator("#product-" + products[0].id);
  await row.locator("summary").click();
  await expect(row.locator("img")).toHaveCount(2);
});
test("admin manages English product pictures and imports a CSV with a matched file", async ({
  page,
}) => {
  const username = "image_admin";
  await db.user.create({
    data: {
      username,
      name: "Admin",
      role: "ADMIN",
      pinHash: await hashPin("12345"),
    },
  });
  const p = await db.product.create({
    data: {
      catalog: "ENGLISH_PICTURE",
      nameEn: "Image Test Chair",
      nameAr: "كرسي صور",
      needsPicture: true,
    },
  });
  await page.goto("/login");
  await page.getByLabel(ar.username).fill(username);
  await page.getByRole("button", { name: ar.loginContinue }).click();
  await page.getByLabel(ar.pin).fill("12345");
  await page.getByRole("button", { name: ar.login }).click();
  await page.waitForURL("**/admin/products");
  await page.getByRole("link", { name: ar.catalogs.ENGLISH_PICTURE }).click();
  const row = page.locator("#product-" + p.id);
  await row.locator("summary").click();
  const input = row.locator('input[type="file"]');
  await input.setInputFiles("src/pdf/assets/logo.png");
  await expect(row.locator("img")).toHaveCount(1);
  await page.reload();
  await row.locator("summary").click();
  await expect
    .poll(() =>
      row
        .locator("img")
        .first()
        .evaluate((img) => (img as HTMLImageElement).naturalWidth),
    )
    .toBeGreaterThan(0);
  await expect(row.getByLabel(ar.needsPicture)).not.toBeChecked();
  await input.setInputFiles("src/pdf/assets/QR.jpg");
  await expect(row.locator("img")).toHaveCount(2);
  const first = row.locator(".picture-item").first();
  const original = await first.locator("img").getAttribute("src");
  await first.getByRole("button", { name: t.later }).click();
  await expect(first.locator("img")).not.toHaveAttribute("src", original!);
  const chooser = page.waitForEvent("filechooser");
  await first.getByRole("button", { name: t.replace }).click();
  await (await chooser).setFiles("src/pdf/assets/logo.png");
  await expect(first.locator("img")).toHaveAttribute("src", original!);
  page.once("dialog", (dialog) => dialog.accept());
  await first.getByRole("button", { name: t.remove }).click();
  await expect(row.locator("img")).toHaveCount(1);
  await row.getByRole("button", { name: t.suggest }).click();
  await row.getByRole("button", { name: t.accept }).click();
  await expect(row.getByLabel(ar.spokenNames, { exact: true })).toHaveValue(
    /موناكو/,
  );
  await page.getByRole("link", { name: t.bulk }).click();
  await page.getByLabel(t.csv).setInputFiles({
    name: "products.csv",
    mimeType: "text/csv",
    buffer: Buffer.from(
      "nameEn,aliases,pictureFileName\nImport Chair,كرسي استيراد|كرسي مستورد,QR.jpg",
    ),
  });
  await page.getByRole("button", { name: t.import }).click();
  await expect(page.getByRole("status").first()).toContainText(ar.saved);
  await page.getByLabel(t.select).setInputFiles("src/pdf/assets/QR.jpg");
  await expect(page.getByRole("combobox")).toHaveValue(/.+/);
  await page.getByRole("button", { name: t.upload }).click();
  await expect(page.getByText(t.done, { exact: true })).toBeVisible({
    timeout: 15000,
  });
});
