import { test, expect } from "@playwright/test";
import { ar } from "@/lib/i18n";
import { hashPin } from "@/server/auth";
import { changeCatalog } from "@/server/catalog";
import { db } from "@/server/db";
import { conversation } from "../fakes/telegram-conversation";

test("web and Telegram show the pieces for two sets before approval", async ({
  page,
}) => {
  const username = "09000000728";
  const chatId = 71828;
  const owner = await db.user.create({
    data: { username: "test_sets_owner", name: "Owner", role: "OWNER" },
  });
  await db.user.create({
    data: {
      username,
      name: "أمين",
      role: "KEEPER",
      pinHash: await hashPin("12345"),
      telegramLink: { create: { telegramUserId: chatId, chatId } },
    },
  });
  const customer = await db.customer.create({
    data: { nameAr: "شركة البلوط", aliases: ["البلوط"] },
  });
  const other = await db.customer.create({ data: { nameAr: "شركة القطن" } });
  const sofa = await db.product.create({ data: { displayName: "كنبة كتان" } });
  const chair = await db.product.create({
    data: { displayName: "فوتيه كتان" },
  });
  const displayName = "أنتريه كتان";
  const alias = "طقم كتان";
  await changeCatalog(owner, {
    kind: "product",
    fields: {
      displayName,
      defaultCustomerId: other.id,
      category: null,
      aliases: [alias],
      components: [
        { pieceId: sofa.id, quantity: 1 },
        { pieceId: chair.id, quantity: 2 },
      ],
    },
  });
  await page.goto("/login");
  await page.getByLabel(ar.username).fill(username);
  await page.getByRole("button", { name: ar.loginContinue }).click();
  await page.getByLabel(ar.pin).fill("12345");
  await page.getByRole("button", { name: ar.login }).click();
  await page.getByRole("button", { name: ar.flow.skip }).click();
  await page.getByRole("link", { name: ar.navigation.manual }).click();
  await page
    .getByRole("combobox", { name: ar.notes.customer, exact: true })
    .selectOption(customer.id);
  await page.getByRole("combobox", { name: ar.notes.product }).fill(alias);
  await page.getByRole("option", { name: new RegExp(displayName) }).click();
  await expect(page.locator(".save-status")).toHaveText(ar.saved);
  await page.getByLabel(ar.productSet.count).fill("٢");
  const expand = page.getByRole("button", { name: ar.productSet.expand });
  if (test.info().project.use.hasTouch) await expand.tap();
  else await expand.click();
  const lines = page.locator(".line-card");
  await expect(lines).toHaveCount(2);
  await expect(
    page.getByRole("combobox", { name: ar.notes.customer, exact: true }),
  ).toHaveValue(customer.id);
  await expect(lines.nth(0)).toContainText(sofa.displayName);
  await expect(lines.nth(1)).toContainText(chair.displayName);
  await expect(
    lines.nth(1).getByLabel(ar.notes.quantity, { exact: true }),
  ).toHaveValue("4");
  await expect(page.locator(".save-status")).toHaveText(ar.saved);
  await page.reload();
  await expect(
    lines.nth(1).getByLabel(ar.notes.quantity, { exact: true }),
  ).toHaveValue("4");

  const chat = conversation(chatId);
  const model = process.env.PARSE_MODEL;
  delete process.env.PARSE_MODEL;
  try {
    await chat.send(`البلوط، ٢ ${alias}`);
  } finally {
    if (model !== undefined) process.env.PARSE_MODEL = model;
  }
  const message = chat.api.messages.at(-1)?.text;
  expect(message).toContain(sofa.displayName);
  expect(message).toContain(chair.displayName);
  expect(message).toContain(ar.telegram.previewTotal(6));
  await page.goto("/notes/new");
  await page.getByRole("combobox", { name: ar.notes.product }).fill(alias);
  await page.getByRole("option", { name: new RegExp(displayName) }).click();
  await expand.click();
  await expect(
    page.getByRole("combobox", { name: ar.notes.customer, exact: true }),
  ).toHaveValue(other.id);
});
