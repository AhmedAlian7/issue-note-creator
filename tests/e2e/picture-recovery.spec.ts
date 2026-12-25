import { test, expect } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { ar } from "@/lib/i18n";
import { hashPin } from "@/server/auth";
import { db } from "@/server/db";
import { nextNoteNumber } from "@/server/counter";

const template = "ENGLISH_PICTURE";
test("missing asset, delayed PDF, approved replacement, pagination and report filters", async ({
  page,
  baseURL,
}) => {
  const username = randomUUID();
  await db.user.create({
    data: {
      username,
      name: "Review owner",
      role: "OWNER",
      pinHash: await hashPin("12345"),
    },
  });
  const customer = await db.customer.create({
    data: { nameAr: "Recovery buyer", defaultTemplate: template },
  });
  const product = await db.product.create({
    data: {
      displayName: "Recovery chair",
      images: {
        create: {
          position: 1,
          width: 100,
          height: 100,
          version: 1,
          cloudinaryPublicId: "absent/" + randomUUID(),
        },
      },
    },
  });
  await page.goto("/login");
  await page.getByLabel(ar.username).fill(username);
  const button = (name: string) =>
    page.getByRole("button", { name, exact: true });
  await button(ar.loginContinue).click();
  await page.getByLabel(ar.pin).fill("12345");
  await button(ar.login).click();
  await page.waitForURL("**/dashboard");
  const post = (data: object) =>
    page.request.post("/api/warehouse", {
      headers: { Origin: baseURL! },
      data,
    });
  async function command(data: object) {
    const response = await post(data);
    expect(response.ok(), await response.text()).toBe(true);
    return response.json();
  }
  const fields = (count: number) => ({
    customerId: customer.id,
    template,
    lines: Array.from({ length: count }, (_, i) => ({
      productId: product.id,
      quantity: i + 1,
      recipientName: "سلمى " + (i + 1),
    })),
  });
  const draft = await command({ action: "create", fields: fields(8) });
  const original = await command({ action: "confirm", id: draft.id });
  const next = await nextNoteNumber();
  const pdf = "/api/notes/" + draft.id + "/pdf";
  const originalBytes = await (await page.request.get(pdf)).body();
  await page.route("**" + pdf, async (route) => {
    await new Promise((resolve) => setTimeout(resolve, 1200));
    await route.continue();
  });
  await page.goto("/notes/" + draft.id);
  await expect(button(ar.notes.print)).toBeDisabled();
  await expect(page.locator(".pdf-pages canvas")).toHaveCount(2, {
    timeout: 30000,
  });
  await expect(button(ar.notes.print)).toBeEnabled();
  const retry = button(ar.pictureNote.retry);
  page.once("dialog", (dialog) => dialog.dismiss());
  await retry.click();
  expect((await post({ action: "retryPictures", id: draft.id })).status()).toBe(
    400,
  );
  page.once("dialog", (dialog) => dialog.accept());
  await retry.click();
  await expect(page.getByRole("main").getByRole("alert")).toHaveText(
    ar.pictureNote.unavailable,
    { timeout: 15000 },
  );
  expect(await db.issueNote.count({ where: { supersedesId: draft.id } })).toBe(
    0,
  );
  await page.goto("/admin/products?filter=failed");
  const row = page.locator("#product-" + product.id);
  await expect(
    row.getByRole("heading").getByText(product.displayName, { exact: true }),
  ).toBeVisible();
  await row.locator("summary").click();
  const chooser = page.waitForEvent("filechooser");
  await row.getByRole("button", { name: ar.images.replace }).click();
  await (await chooser).setFiles("tests/fixtures/en-picture/image7.png");
  // A successful replacement removes this product from the failed filter.
  await expect(row).toHaveCount(0);
  await page.goto(
    "/admin/products?q=" + encodeURIComponent(product.displayName),
  );
  await row.locator("summary").click();
  await expect
    .poll(() =>
      row
        .locator(".picture-item img")
        .evaluate((img) => (img as HTMLImageElement).naturalWidth),
    )
    .toBeGreaterThan(0);
  await page.goto("/notes/" + draft.id);
  page.once("dialog", (dialog) => dialog.accept());
  await retry.click();
  await page.waitForURL(
    (url) =>
      url.pathname.startsWith("/notes/") && !url.pathname.endsWith(draft.id),
  );
  await expect(page.locator(".pdf-pages canvas")).toHaveCount(2, {
    timeout: 30000,
  });
  await expect(retry).toHaveCount(0);
  const revised = await db.issueNote.findUniqueOrThrow({
    where: { supersedesId: draft.id },
  });
  expect(revised).toMatchObject({
    version: 2,
    number: original.number,
    pictureIncomplete: false,
  });
  expect(await nextNoteNumber()).toBe(next);
  expect(
    (await (await page.request.get(pdf)).body()).equals(originalBytes),
  ).toBe(true);
  expect(
    (
      await post({ action: "retryPictures", id: draft.id, approved: true })
    ).status(),
  ).toBe(409);
  const duplicate = await command({ action: "duplicate", id: revised.id });
  expect(duplicate.template).toBe(template);
  expect(duplicate.lines[7].recipientName).toBe("سلمى 8");
  await command({ action: "edit", id: duplicate.id, fields: fields(14) });
  const second = await command({ action: "confirm", id: duplicate.id });
  expect(second.number).toBe(next);
  await page.goto("/notes/" + second.id);
  await expect(page.locator(".pdf-pages canvas")).toHaveCount(2, {
    timeout: 30000,
  });
  const day = original.date.slice(0, 10);
  const report = async (catalog: string) => {
    const result = await page.request.get("/api/reports/export", {
      params: { template: catalog, from: day, to: day, format: "csv" },
    });
    expect(result.ok()).toBe(true);
    return (await result.text())
      .split("\n")
      .filter((line) => line.includes("Recovery chair"));
  };
  expect(await report(template)).toHaveLength(22);
  expect(await report("ARABIC_STANDARD")).toHaveLength(0);
  await command({ action: "void", id: second.id, reason: "اختبار" });
  expect(await report(template)).toHaveLength(8);
  await page.goto(
    "/archive?template=" +
      template +
      "&status=VOIDED&customerId=" +
      customer.id,
  );
  await expect(page.locator(".note-row")).toContainText(String(next));
});
