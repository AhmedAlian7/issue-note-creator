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
  const setId = await changeCatalog(owner, {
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
  await expect(page.getByLabel(ar.productSet.layout)).toHaveValue("separate");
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
  await page.getByRole("button", { name: ar.productSet.collapse }).click();
  await expect(lines).toHaveCount(1);
  await expect(lines).toContainText(displayName);
  await expect(
    lines.getByLabel(ar.notes.quantity, { exact: true }),
  ).toHaveValue("2");
  await page.getByRole("button", { name: ar.productSet.split }).click();
  await expect(lines).toHaveCount(2);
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
  await chat.press(chat.button(ar.telegram.confirm));
  expect(chat.api.documents).toHaveLength(1);
  await db.product.update({
    where: { id: setId },
    data: { singleLineSet: true },
  });
  delete process.env.PARSE_MODEL;
  try {
    await chat.send(`٢ ${alias}`);
  } finally {
    if (model !== undefined) process.env.PARSE_MODEL = model;
  }
  const singlePreview = chat.api.messages.at(-1)?.text;
  expect(singlePreview).toContain(other.nameAr);
  expect(singlePreview).toContain(displayName);
  expect(singlePreview).toContain(ar.telegram.previewTotal(2));
  await db.product.update({
    where: { id: setId },
    data: { singleLineSet: false },
  });
  await page.goto("/notes/new");
  await page.getByRole("combobox", { name: ar.notes.product }).fill(alias);
  await page.getByRole("option", { name: new RegExp(displayName) }).click();
  await page.getByLabel(ar.productSet.layout).selectOption("single");
  await page.getByRole("button", { name: ar.productSet.addSingle }).click();
  await expect(lines).toHaveCount(1);
  await expect(
    page.getByRole("combobox", { name: ar.notes.customer, exact: true }),
  ).toHaveValue(other.id);
  await page
    .getByRole("button", { name: ar.notes.summary, exact: true })
    .click();
  await page
    .getByRole("button", { name: ar.notes.confirm, exact: true })
    .click();
  await expect(page.locator(".issued canvas")).toBeVisible({ timeout: 30000 });
  const note = await db.issueNote.findFirstOrThrow({
    where: { customerId: other.id, status: "CONFIRMED" },
    include: { lines: true },
  });
  expect(note.lines).toMatchObject([
    { printedMainName: displayName, printedPieceName: null, quantity: 1 },
  ]);
});

test("save the set preference, override it and issue a single row with the default customer", async ({
  page,
}) => {
  const owner = await db.user.create({
    data: {
      name: "Owner",
      username: "set_defaults_owner",
      role: "OWNER",
      pinHash: await hashPin("12345"),
    },
  });
  const customer = await db.customer.create({
    data: { nameAr: "شركة الحرير", defaultTemplate: "ENGLISH_PICTURE" },
  });
  const chair = await db.product.create({
    data: { displayName: "Silk chair" },
  });
  const set = await changeCatalog(owner, {
    kind: "product",
    fields: {
      displayName: "Silk suite",
      aliases: [],
      category: null,
      components: [{ pieceId: chair.id, quantity: 3 }],
    },
  });
  await page.goto("/login");
  await page.getByLabel(ar.username).fill(owner.username);
  await page.getByRole("button", { name: ar.loginContinue }).click();
  await page.getByLabel(ar.pin).fill("12345");
  await page.getByRole("button", { name: ar.login, exact: true }).click();
  await page.waitForURL((url) => url.pathname !== "/login");
  await page.goto("/admin/products");
  const row = page.locator("#product-" + set);
  await row.getByText(ar.edit, { exact: true }).click();
  await row.getByLabel(ar.defaultCustomer).selectOption(customer.id);
  await row.getByLabel(ar.productSet.defaultLayout).selectOption("single");
  await row.getByRole("button", { name: ar.save, exact: true }).click();
  await expect(row.locator("form .action-feedback")).toHaveText(ar.saved);
  await page.goto("/notes/new");
  await page
    .getByRole("combobox", { name: ar.notes.product })
    .fill("Silk suite");
  await page.getByRole("option", { name: /Silk suite/ }).click();
  await expect(page.getByLabel(ar.productSet.layout)).toHaveValue("single");
  await page.getByLabel(ar.productSet.count).fill("2");
  await page.getByLabel(ar.productSet.layout).selectOption("separate");
  await page.getByRole("button", { name: ar.productSet.expand }).click();
  await expect(page.locator(".line-card")).toContainText(chair.displayName);
  await expect(page.getByLabel(ar.notes.quantity, { exact: true })).toHaveValue(
    "6",
  );
  await page.getByRole("button", { name: ar.productSet.collapse }).click();
  await expect(
    page.getByRole("combobox", { name: ar.notes.customer, exact: true }),
  ).toHaveValue(customer.id);
  await page.getByLabel(ar.pictureNote.recipient, { exact: true }).fill("منى");
  await expect(page.locator(".save-status")).toHaveText(ar.saved, {
    timeout: 10000,
  });
  await page.reload();
  await expect(page.locator(".line-card")).toContainText("Silk suite");
  await expect(page.getByLabel(ar.notes.quantity, { exact: true })).toHaveValue(
    "2",
  );
  await page
    .getByRole("button", { name: ar.notes.summary, exact: true })
    .click();
  await page
    .getByRole("button", { name: ar.notes.confirm, exact: true })
    .click();
  await expect(page.locator(".issued canvas")).toBeVisible({ timeout: 30000 });
  const note = await db.issueNote.findFirstOrThrow({
    where: { customerId: customer.id, status: "CONFIRMED" },
    include: { lines: true },
  });
  expect(note.lines).toMatchObject([
    {
      productId: set,
      printedMainName: "Silk suite",
      printedPieceName: null,
      quantity: 2,
      recipientName: "منى",
    },
  ]);
  expect(
    (await db.product.findUniqueOrThrow({ where: { id: set } })).singleLineSet,
  ).toBe(true);
});
