import { test, expect } from "@playwright/test";
import { hashPin } from "@/server/auth";
import { db } from "@/server/db";
import { createDraft, confirmNote } from "@/server/notes";
import { templates } from "@/pdf/templates";
import { ar } from "@/lib/i18n";

test("an admin changes CARPITURE's default and filters the resulting issue in the archive", async ({
  page,
}) => {
  const username = "template_admin";
  await db.user.create({
    data: {
      username,
      name: "Admin",
      role: "ADMIN",
      pinHash: await hashPin("12345"),
    },
  });
  const keeper = await db.user.create({
    data: { username: "template_keeper", name: "Keeper", role: "KEEPER" },
  });
  const customer = await db.customer.create({ data: { nameAr: "CARPITURE" } });
  const product = await db.product.create({
    data: {
      nameAr: "كرسي موناكو",
      nameEn: "Monaco Chair",
      catalog: "ENGLISH_PICTURE",
    },
  });
  await page.goto("/login");
  await page.getByLabel(ar.username).fill(username);
  await page.getByRole("button", { name: ar.loginContinue }).click();
  await page.getByLabel(ar.pin).fill("12345");
  await page.getByRole("button", { name: ar.login }).click();
  await page.waitForURL((url) => url.pathname !== "/login");
  await page.goto("/admin/customers");
  const row = page.locator(".management-row").filter({ hasText: "CARPITURE" });
  await row.locator("summary").click();
  await row.getByLabel(ar.defaultTemplate).selectOption("ENGLISH_PICTURE");
  await row.getByRole("button", { name: ar.save, exact: true }).click();
  await expect(row.getByText(ar.saved, { exact: true })).toBeVisible();
  const draft = await createDraft(keeper, {
    customerId: customer.id,
    lines: [{ productId: product.id, quantity: 1 }],
  });
  expect(draft.template).toBe("ENGLISH_PICTURE");
  const original = templates.ENGLISH_PICTURE.render;
  try {
    templates.ENGLISH_PICTURE.render = async () => Buffer.from("%PDF-test");
    await confirmNote(keeper, draft.id);
  } finally {
    templates.ENGLISH_PICTURE.render = original;
  }
  await page.goto("/archive");
  await page.getByText(ar.issueUi.archiveFilters, { exact: true }).click();
  await page.locator('select[name="template"]').selectOption("ENGLISH_PICTURE");
  await expect(page).toHaveURL(/template=ENGLISH_PICTURE/);
  await expect(
    page.locator(".note-row").filter({ hasText: "CARPITURE" }),
  ).toContainText(ar.templates.ENGLISH_PICTURE);
});
