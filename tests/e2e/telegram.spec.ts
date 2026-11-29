import "dotenv/config";
import { test, expect } from "@playwright/test";
import { db } from "@/server/db";
import { hashPin } from "@/server/auth";
import { ar } from "@/lib/i18n";
import { projectUpdate } from "@/server/telegram/update";
import { handleUpdate } from "@/server/telegram/handler";
import { FakeTelegramApi } from "../fakes/telegram";
import { conversation } from "../fakes/telegram-conversation";
import { catalog } from "../fixtures/telegram/catalog";
import { fixtures } from "../fixtures/telegram/cases";
import { renderNotePdf } from "@/pdf/render-note-pdf";
import { company } from "@/lib/report-config";
import { hasPoppler, samePdfContent } from "../../scripts/pdf-comparison";
test("admin generates a one-time link and revokes keeper access", async ({
  page,
  isMobile,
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
  if (isMobile) await page.locator(".brand-mobile-nav summary").click();
  await page.getByRole("link", { name: ar.telegram.title }).click();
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

test("confirms the Telegram example once and serves the same PDF from the web archive", async ({
  page,
}) => {
  const t = ar.telegram;
  const chatId = 12346;
  const username = "09000000984";
  const keeper = await db.user.create({
    data: {
      username,
      name: "أمين أذون تيليجرام",
      role: "KEEPER",
      pinHash: await hashPin("12345"),
      telegramLink: { create: { telegramUserId: chatId, chatId } },
    },
  });
  const { nameAr, aliases } = catalog.customers[0];
  const customer = await db.customer.create({ data: { nameAr, aliases } });
  await db.product.createMany({
    data: catalog.products
      .filter(({ id }) =>
        ["shell-3", "shell-2", "sydney-3", "sydney-2"].includes(id),
      )
      .map(({ nameAr, aliases }) => ({ nameAr, aliases })),
  });
  const chat = conversation(chatId);
  const model = process.env.PARSE_MODEL;
  delete process.env.PARSE_MODEL;
  try {
    await chat.send(fixtures[0].text);
    await chat.press(chat.button(t.addProduct));
    await chat.press(chat.button(t.confirmProduct));
    await chat.send("خلي كرسي طوكيو 8");
  } finally {
    if (model !== undefined) process.env.PARSE_MODEL = model;
  }
  expect(chat.api.messages).toHaveLength(1);
  expect(chat.api.messages[0].text).toContain(t.previewTotal(18));
  const confirm = chat.button(t.confirm);
  const update = chat.buttonUpdate(confirm);
  await Promise.all([
    chat.dispatch(update),
    chat.press(confirm),
    chat.dispatch(update),
  ]);
  expect(chat.api.documents).toHaveLength(1);
  const [note] = await db.issueNote.findMany({
    where: { createdById: keeper.id },
    include: {
      lines: { orderBy: { position: "asc" }, include: { product: true } },
    },
  });
  expect(note).toMatchObject({
    source: "TELEGRAM",
    customerId: customer.id,
    status: "CONFIRMED",
  });
  expect(await db.issueNote.count({ where: { createdById: keeper.id } })).toBe(
    1,
  );
  expect(
    await db.auditLog.findFirst({
      where: { action: "confirm", entityId: note.id },
    }),
  ).toMatchObject({ after: { telegramUserId: String(chatId) } });
  const [document] = chat.api.documents;
  expect(document.caption).toBe(t.pdfCaption(note.number!, customer.nameAr));
  expect(document.filename).toBe(`issue-note-${note.number}.pdf`);
  expect(chat.api.messages[0].text).toContain(t.confirmed);

  await page.goto("/login");
  await page.getByLabel(ar.username).fill(username);
  await page.getByRole("button", { name: ar.loginContinue }).click();
  await page.getByLabel(ar.pin).fill("12345");
  await page.getByRole("button", { name: ar.login }).click();
  await page.waitForURL("**/workspace");
  await page.goto("/archive");
  await expect(page.locator(`a[href="/notes/${note.id}"]`)).toContainText(
    t.title,
  );
  const pdf = await page.request.get(`/api/notes/${note.id}/pdf`);
  expect(pdf.ok()).toBe(true);
  expect(await pdf.body()).toEqual(Buffer.from(document.bytes));
  if (hasPoppler()) {
    const config = await db.setting.findUnique({ where: { key: "company" } });
    const web = await renderNotePdf({
      number: note.number!,
      customerName: customer.nameAr,
      date: note.date.toISOString().slice(0, 10).split("-").reverse().join("/"),
      company: company.safeParse(config?.value).data,
      lines: note.lines.map((line) => ({
        ...line,
        productName: line.product.nameAr,
      })),
    });
    expect(await samePdfContent(Buffer.from(document.bytes), web)).toBe(true);
  }
});
