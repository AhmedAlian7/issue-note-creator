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
import {
  acceptUpdate,
  openQueue,
  startConsumer,
} from "@/server/telegram/queue";
import { telegramQuality } from "@/server/telegram/quality";
import { confirmNote, createDraft } from "@/server/notes";
import { learnAlias } from "@/server/voice-alias";
import { normalize } from "@/ai/matching";
import { cairoDay } from "@/server/reports/period";
test("admin generates a one-time link and revokes keeper access", async ({
  page,
  isMobile,
}) => {
  test.setTimeout(120000);
  const username = "09000000982";
  const admin = await db.user.create({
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
  await page.waitForURL("**/admin/products");
  if (isMobile) await page.locator(".brand-mobile-nav summary").click();
  await page.getByRole("link", { name: ar.telegram.title }).click();
  await expect(
    page.getByRole("heading", { name: ar.telegram.webhook }),
  ).toBeVisible();
  await page.getByRole("button", { name: ar.telegram.registerWebhook }).click();
  await expect(
    page
      .getByRole("status")
      .filter({ hasText: ar.telegram.webhookRegistrationFailed }),
  ).toBeVisible();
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

  const product = await db.product.create({
    data: { displayName: "كرسي روتانا" },
  });
  const phrase = "كرسي الردهة";
  await learnAlias(admin, "product", product.id, phrase);
  await page.reload();
  const alias = page
    .getByRole("listitem")
    .filter({ hasText: normalize(phrase) });
  await expect(alias).toBeVisible();
  await alias.getByRole("button", { name: ar.telegram.removeAlias }).click();
  await expect(alias).toHaveCount(0);
  expect(
    (await db.product.findUniqueOrThrow({ where: { id: product.id } })).aliases,
  ).toEqual([]);
  await db.product.update({
    where: { id: product.id },
    data: { active: false },
  });

  await page.goto("/admin/telegram/quality");
  await page.waitForURL("**/admin/products");
  await page.goto("/settings");
  await expect(
    page.getByRole("heading", { name: ar.telegram.settings }),
  ).toBeVisible();
  await expect(
    page.getByRole("heading", { name: ar.confirmationEmail.settings }),
  ).toHaveCount(0);
  await page.getByLabel(ar.telegram.duplicateWindow).fill("11");
  await page.getByRole("button", { name: ar.telegram.saveSettings }).click();
  await expect(
    page.getByRole("status").filter({ hasText: ar.telegram.settingsSaved }),
  ).toBeVisible();
  await page.reload();
  await expect(page.getByLabel(ar.telegram.duplicateWindow)).toHaveValue("11");
});

test("owner sees a simulated day of conversations and confirmations by source", async ({
  page,
  isMobile,
}) => {
  const t = ar.telegram;
  const chatId = 12347;
  const [owner, keeper, customer, product] = await Promise.all([
    db.user.create({
      data: {
        username: "09000000985",
        name: "مالك المخزن",
        role: "OWNER",
        pinHash: await hashPin("12345"),
      },
    }),
    db.user.create({
      data: {
        username: "09000000986",
        name: "أمين المخزن",
        role: "KEEPER",
        telegramLink: { create: { telegramUserId: chatId, chatId } },
      },
    }),
    db.customer.create({
      data: { nameAr: "شركة القلعة", aliases: ["القلعة"] },
    }),
    db.product.create({ data: { displayName: "طاولة فالنسيا" } }),
  ]);
  const day = cairoDay();
  const before = (await telegramQuality(owner)).days.find(
    (row) => row.day === day,
  )!;
  const priorDrafts = (
    await db.telegramDraftLog.findMany({ select: { startedAt: true } })
  ).filter(({ startedAt }) => cairoDay(startedAt) === day).length;
  const chat = conversation(chatId);
  const queue = await openQueue(true);
  const model = process.env.PARSE_MODEL;
  delete process.env.PARSE_MODEL;
  try {
    await startConsumer(queue, chat.api);
    const dispatch = async (
      update:
        | ReturnType<typeof chat.textUpdate>
        | ReturnType<typeof chat.buttonUpdate>,
    ) => {
      await acceptUpdate(update, queue);
      await expect
        .poll(
          async () =>
            (
              await db.telegramUpdateLog.findUnique({
                where: { updateId: update.update_id },
              })
            )?.status,
          { timeout: 30_000 },
        )
        .toBe("processed");
    };
    await dispatch(chat.textUpdate("اذن القلعة ٢ طاولة فالنسيا"));
    await dispatch(chat.buttonUpdate(chat.button(t.confirm)));
    await dispatch(chat.textUpdate("اذن القلعة\nطاولة فالنسيا"));
    await dispatch(chat.textUpdate("٣"));
    await dispatch(chat.buttonUpdate(chat.button(t.confirm)));
    expect(chat.api.documents).toHaveLength(2);
  } finally {
    await queue.stop();
    if (model !== undefined) process.env.PARSE_MODEL = model;
  }
  const draft = await createDraft(keeper, {
    customerId: customer.id,
    lines: [{ productId: product.id, quantity: 4 }],
  });
  await confirmNote(keeper, draft.id);

  await page.goto("/login");
  await page.getByLabel(ar.username).fill(owner.username);
  await page.getByRole("button", { name: ar.loginContinue }).click();
  await page.getByLabel(ar.pin).fill("12345");
  await page.getByRole("button", { name: ar.login }).click();
  await page.waitForURL("**/dashboard");
  if (isMobile) await page.locator(".brand-mobile-nav summary").click();
  await page.getByRole("link", { name: ar.quality.title }).click();
  const row = page.getByRole("row").filter({ hasText: day });
  const digits = new Intl.NumberFormat("ar-EG", { maximumFractionDigits: 2 });
  const daily = await telegramQuality(owner);
  const current = daily.days.find((record) => record.day === day)!;
  expect(current.averageQuestions).toBeCloseTo(
    (before.averageQuestions * priorDrafts + 1) / (priorDrafts + 2),
  );
  await expect(row.getByRole("cell")).toHaveText(
    [
      before.messages + 3,
      before.noQuestions + 1,
      before.withQuestions + 1,
      current.averageQuestions,
      before.web + 1,
      before.telegram + 2,
    ].map((count) => digits.format(count)),
  );
  await expect(
    page.getByRole("listitem").filter({ hasText: product.displayName }),
  ).toContainText(ar.quality.quantity);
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
  const customer = await db.customer.create({
    data: { nameAr: "شركة السرو", aliases: ["السرو"] },
  });
  for (const { nameAr, aliases } of catalog.products.filter(({ id }) =>
    ["shell-3", "shell-2", "sydney-3", "sydney-2"].includes(id),
  )) {
    if (!(await db.product.findFirst({ where: { displayName: nameAr } })))
      await db.product.create({ data: { displayName: nameAr, aliases } });
  }
  const chat = conversation(chatId);
  const model = process.env.PARSE_MODEL;
  delete process.env.PARSE_MODEL;
  try {
    await chat.send(
      fixtures[0].text
        .replace("مينون", "السرو")
        .replace("كرسي طوكيو", "خزانة بنفسج"),
    );
    await chat.press(chat.button(t.addProduct));
    await chat.press(chat.button(t.confirmProduct));
    await chat.send("خلي خزانة بنفسج 8");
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
        productName: line.product.displayName,
      })),
    });
    expect(await samePdfContent(Buffer.from(document.bytes), web)).toBe(true);
  }
});
