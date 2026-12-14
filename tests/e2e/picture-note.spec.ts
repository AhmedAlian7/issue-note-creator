import { test, expect, type Page } from "@playwright/test";
import { getDocument } from "pdfjs-dist/legacy/build/pdf.mjs";
import { ar } from "@/lib/i18n";
import { db } from "@/server/db";
import { nextNoteNumber } from "@/server/counter";
import { hashPin } from "@/server/auth";
const t = ar.notes,
  p = ar.pictureNote,
  catalog = "ENGLISH_PICTURE";
test.use({
  viewport:
    process.env.E2E_DESKTOP === "1"
      ? { width: 1440, height: 900 }
      : { width: 360, height: 800 },
  permissions: ["microphone"],
  launchOptions: {
    args: [
      "--use-fake-device-for-media-stream",
      "--use-fake-ui-for-media-stream",
    ],
  },
});
async function login(page: Page, role: "KEEPER" | "ADMIN") {
  const actor = await db.user.create({
    data: {
      username: "picture_" + role.toLowerCase(),
      role,
      name: role,
      pinHash: await hashPin("12345"),
    },
  });
  const loginPage = await page.goto("/login");
  expect(loginPage?.status()).toBe(200);
  await expect(page.getByLabel(ar.username)).toBeVisible({ timeout: 15000 });
  await page.getByLabel(ar.username).fill(actor.username);
  await page.getByRole("button", { name: ar.loginContinue }).click();
  await page.getByLabel(ar.pin).fill("12345");
  await page.getByRole("button", { name: ar.login, exact: true }).click();
  await page.waitForURL((url) => url.pathname !== "/login", { timeout: 15000 });
  return actor;
}
test("CARPITURE text, correction, catalog switch, preview, issue and voice", async ({
  page,
  browser,
}) => {
  page.setDefaultTimeout(15000);
  const customer = await db.customer.create({
    data: {
      nameAr: "CARPITURE",
      defaultTemplate: catalog,
      aliases: ["كاربيتشر"],
    },
  });
  const chair = await db.product.create({
    data: { nameAr: "موناكو", nameEn: "Monaco", catalog, aliases: ["موناكو"] },
  });
  await db.product.create({
    data: { nameAr: "مارلي", nameEn: "Marley", catalog, aliases: ["مارلي"] },
  });
  const admin = await browser.newPage({
    baseURL: test.info().project.use.baseURL,
  });
  admin.setDefaultTimeout(15000);
  await login(admin, "ADMIN");
  await admin.goto("/admin/products?catalog=" + catalog);
  const row = admin.locator("#product-" + chair.id);
  await row.locator("summary").click();
  await row
    .locator('input[type="file"]')
    .setInputFiles("tests/fixtures/en-picture/image7.png");
  await expect(row.locator("img")).toHaveCount(1);
  await admin.close();
  const keeper = await login(page, "KEEPER");
  const button = (name: string) =>
    page.getByRole("button", { name, exact: true });
  const choose = () =>
    page
      .getByRole("combobox", { name: p.captureCustomer, exact: true })
      .selectOption(customer.id);
  await button(ar.flow.skip).click();
  await choose();
  await expect(page.locator(".capture-customer")).toContainText(
    ar.templates[catalog],
  );
  await button(ar.flow.type).click();
  await page
    .getByLabel(ar.voice.text)
    .fill("٢ Monaco - منى\nمارليي تلاتة باسم أحمد\nترابيزة مرجان 1 للعميل علي");
  await button(ar.voice.parse).click();
  await expect(page.locator(".GREEN img")).toBeVisible();
  await page
    .locator(".YELLOW")
    .getByRole("button", { name: "Marley", exact: true })
    .click();
  await page
    .locator(".RED")
    .getByRole("button", { name: ar.voice.add })
    .click();
  await button(p.suggest).click();
  const print = page.getByLabel(ar.printName, { exact: true });
  await expect(print).toHaveValue("Coral Table");
  await print.fill("Coral Desk");
  await button(ar.save).click();
  await expect(page.locator(".GREEN")).toHaveCount(3);
  await expect(page.getByText(p.noPicture)).toHaveCount(2);
  await button(p.change).click();
  await expect(
    page.locator(".RED").filter({ hasText: "ترابيزة مرجان" }),
  ).toHaveCount(1);
  await button(p.change).click();
  await expect(page.locator(".GREEN")).toHaveCount(3);
  await expect(page.getByLabel(p.recipient).first()).toHaveValue("منى");
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(
    page.viewportSize()!.width,
  );
  await page.screenshot({
    path: test.info().outputPath("picture-review.png"),
    fullPage: true,
    scale: "css",
  });
  const next = await nextNoteNumber();
  await button(p.preview).click();
  const dialog = page.getByRole("dialog", { name: p.preview });
  await expect(dialog.locator("canvas")).toBeVisible({ timeout: 30000 });
  expect(await nextNoteNumber()).toBe(next);
  await dialog.getByRole("button", { name: ar.back }).click();
  await button(t.summary).click();
  await button(t.confirm).click();
  await expect(page.locator(".issued canvas")).toBeVisible({ timeout: 30000 });
  const note = await db.issueNote.findFirstOrThrow({
    where: { createdById: keeper.id, status: "CONFIRMED" },
  });
  expect(note.number).toBe(next);
  const response = await page.request.get("/api/notes/" + note.id + "/pdf");
  const task = getDocument({ data: new Uint8Array(await response.body()) });
  try {
    const doc = await task.promise;
    const text = (await (await doc.getPage(1)).getTextContent()).items
      .map((item) => ("str" in item ? item.str : ""))
      .join("")
      .normalize("NFKC")
      .replace(/\s/g, "");
    for (const name of [
      String(next),
      "CARPITURE",
      "Monaco",
      "Marley",
      "CoralDesk",
    ])
      expect(text).toContain(name);
    for (const name of ["منى", "أحمد", "علي"])
      expect(
        [text, [...text].reverse().join("")].some((s) => s.includes(name)),
        text,
      ).toBe(true);
  } finally {
    await task.destroy();
  }
  await page.goto("/archive");
  await expect(
    page
      .locator(".note-row")
      .filter({ hasText: String(next) })
      .first(),
  ).toContainText(ar.templates[catalog]);
  await page.goto("/workspace");
  await choose();
  await button(ar.voice.start).click();
  await expect(page.locator(".capture-panel time")).toHaveText(/^0:0[1-9]$/);
  await button(ar.voice.stop).click();
  await expect(page.getByLabel(p.recipient).first()).toHaveValue("منى");
  await button(t.summary).click();
  await button(t.confirm).click();
  await expect(page.locator(".issued canvas")).toBeVisible({ timeout: 30000 });
});
