import { test, expect, type Page } from "@playwright/test";
import { getDocument } from "pdfjs-dist/legacy/build/pdf.mjs";
import { ar } from "@/lib/i18n";
import { hashPin } from "@/server/auth";
import { db } from "@/server/db";
import { berlin } from "../fixtures/voice/sets";

test.use({ viewport: { width: 360, height: 800 } });
const t = ar.productSet,
  p = ar.pictureNote;
async function login(page: Page, role: "KEEPER" | "ADMIN") {
  const actor = await db.user.create({
    data: {
      username: "english_sets_" + role.toLowerCase(),
      role,
      name: role,
      pinHash: await hashPin("12345"),
    },
  });
  await page.goto("/login");
  await page.getByLabel(ar.username).fill(actor.username);
  await page.getByRole("button", { name: ar.loginContinue }).click();
  await page.getByLabel(ar.pin).fill("12345");
  await page.getByRole("button", { name: ar.login, exact: true }).click();
  await page.waitForURL((url) => url.pathname !== "/login");
  return actor;
}
async function pdfRows(bytes: Buffer, count: number, recipient = false) {
  const task = getDocument({ data: new Uint8Array(bytes) });
  try {
    const pdf = await task.promise;
    expect(pdf.numPages).toBe(1);
    const items = (await (await pdf.getPage(1)).getTextContent()).items.flatMap(
      (i) => ("str" in i ? [i] : []),
    );
    const serials = items.filter(
      (i) => i.transform[4] < 65 && /^0[1-7]$/.test(i.str),
    );
    expect(serials.length).toBe(7);
    for (const [i, serial] of serials.entries()) {
      const text = items
        .filter(
          (item) =>
            item.transform[4] > 72 &&
            item.transform[4] < 247 &&
            Math.abs(item.transform[5] - serial.transform[5]) < 32,
        )
        .map((item) => item.str)
        .join("")
        .normalize("NFKC")
        .replace(/\s/g, "");
      if (i >= count) expect(text).toBe("");
      else {
        expect(text).toContain(
          "NewBerlinCornerSet–" + berlin[i][0].replace(/\s/g, ""),
        );
        if (recipient) expect(text).toMatch(/منى|ىنم/);
      }
    }
  } finally {
    await task.destroy();
  }
}
test("English picture set with inline pictures, grouped review, padded preview and specific pieces", async ({
  page,
  browser,
}) => {
  test.setTimeout(180000);
  const admin = await browser.newPage({
    viewport: { width: 360, height: 800 },
    baseURL: test.info().project.use.baseURL,
  });
  await login(admin, "ADMIN");
  await admin.goto("/admin/products?catalog=ENGLISH_PICTURE");
  await admin.getByText(t.add, { exact: true }).click();
  const form = admin.locator(".management-header details[open] > form");
  await form.locator('[name="nameAr"]').fill("ركنة نيو برلين");
  await form.locator('[name="nameEn"]').fill("New Berlin Corner Set");
  await form.locator('[name="aliases"]').fill("ركنة برلين، نيو برلين");
  await expect(form.locator('input[type="file"]')).toHaveCount(0);
  for (const [i, [nameEn, nameAr]] of berlin.entries()) {
    if (i)
      await form.getByRole("button", { name: t.addPiece, exact: true }).click();
    await form.getByRole("button", { name: t.newPiece }).last().click();
    const dialog = admin.getByRole("dialog");
    await dialog.locator('[name="nameAr"]').fill(nameAr);
    await dialog.locator('[name="nameEn"]').fill(nameEn);
    await dialog.locator('[name="aliases"]').fill(nameAr);
    await dialog
      .locator('input[type="file"]')
      .setInputFiles("tests/fixtures/en-picture/image7.png");
    await expect(dialog.locator("img")).toHaveCount(1);
    await dialog.getByRole("button", { name: t.savePiece }).click();
    await expect(dialog).toHaveCount(0, { timeout: 15000 });
    await expect(form.locator("select").last()).not.toHaveValue("");
  }
  await form.getByRole("button", { name: ar.save, exact: true }).click();
  await expect(form.locator("output")).toHaveText(ar.saved);
  await expect(
    admin
      .locator(".management-row")
      .filter({ hasText: "New Berlin Corner Set" }),
  ).toContainText(t.pieces(7));
  expect(await admin.evaluate(() => document.documentElement.scrollWidth)).toBe(
    360,
  );
  await admin.close();
  const customer = await db.customer.create({
    data: { nameAr: "Set Buyer", defaultTemplate: "ENGLISH_PICTURE" },
  });
  const keeper = await login(page, "KEEPER");
  const button = (name: string) =>
    page.getByRole("button", { name, exact: true });
  await button(ar.flow.skip).click();
  async function type(text: string) {
    await page.getByLabel(p.captureCustomer).selectOption(customer.id);
    await button(ar.flow.type).click();
    await page.getByLabel(ar.voice.text).fill(text);
    await button(ar.voice.parse).click();
  }
  async function preview(n: number) {
    const res = page.waitForResponse(
      (r) =>
        r.url().endsWith("/api/warehouse") &&
        r.request().postData()?.includes("previewPicture") === true,
    );
    await button(p.preview).click();
    await pdfRows(await (await res).body(), n);
    await page
      .getByRole("dialog")
      .getByRole("button", { name: ar.back })
      .click();
  }
  await type("اذن ركنة نيو برلين");
  const cards = page.locator(".line-card");
  await expect(cards).toHaveCount(7);
  await expect(cards.locator("img")).toHaveCount(7);
  await expect(page.locator(".set-header")).toHaveCount(1);
  await cards
    .last()
    .getByRole("button", { name: ar.notes.remove, exact: true })
    .click();
  await expect(cards).toHaveCount(6);
  await preview(6);
  await page.getByLabel(t.restore).selectOption({ label: "Ottoman" });
  await expect(cards).toHaveCount(7);
  await preview(7);
  await page.locator(".set-header").getByLabel(t.count).fill("2");
  await page.getByLabel(t.groupRecipient).fill("منى");
  for (let i = 0; i < 7; i++) {
    await expect(
      cards.nth(i).getByLabel(ar.notes.quantity, { exact: true }),
    ).toHaveValue("2");
    await expect(cards.nth(i).getByLabel(p.recipient)).toHaveValue("منى");
  }
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(
    360,
  );
  await button(ar.notes.summary).click();
  await button(ar.notes.confirm).click();
  await expect(page.locator(".issued canvas")).toBeVisible({ timeout: 30000 });
  const note = await db.issueNote.findFirstOrThrow({
    where: { createdById: keeper.id, status: "CONFIRMED" },
  });
  await pdfRows(
    await (await page.request.get("/api/notes/" + note.id + "/pdf")).body(),
    7,
    true,
  );
  await page.goto("/workspace");
  await type("اذن بشازلونج ركنة برلين وكرسي برلين");
  await expect(cards).toHaveCount(2);
  await expect(cards.nth(0)).toContainText(
    "New Berlin Corner Set – Chaise Module",
  );
  await expect(cards.nth(1)).toContainText("New Berlin Corner Set – Chair");
  await button(ar.notes.summary).click();
  await button(ar.notes.confirm).click();
  await expect(page.locator(".issued canvas")).toBeVisible({ timeout: 30000 });
});
