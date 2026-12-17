import { expect, it, vi } from "vitest";
import { readFile } from "node:fs/promises";
import { db } from "@/server/db";
import {
  createDraft,
  updateDraft,
  confirmNote,
  supersedeNote,
  voidNote,
  duplicateNote,
  listNotes,
  getNote,
  archiveStatus,
  archivePageSize,
  NoteConflict,
} from "@/server/notes";
import { renderNotePdf } from "@/pdf/render-note-pdf";
import { Denied } from "@/server/permissions";
import { nextNoteNumber, NoteNumberTooLow } from "@/server/counter";
vi.mock("@/pdf/render-note-pdf", () => ({
  renderNotePdf: vi.fn(async () => Buffer.from("%PDF-test")),
}));
it("pages filtered keeper notes in stable order when creation dates tie", async () => {
  const [keeper, other] = await db.user.createManyAndReturn({
    data: ["archive-keeper", "archive-other"].map((username) => ({
      username,
      name: username,
      role: "KEEPER",
    })),
  });
  const customer = await db.customer.create({
    data: { nameAr: "عميل اختبار الأرشيف" },
  });
  const createdAt = new Date("2026-11-30T12:00:00.000Z");
  const notes = await db.issueNote.createManyAndReturn({
    data: Array.from({ length: archivePageSize + 3 }, (_, index) => ({
      createdById: index === 0 ? other.id : keeper.id,
      customerId: customer.id,
      date: createdAt,
      createdAt,
    })),
  });
  const filter = { status: "DRAFT", q: customer.nameAr };
  const first = await listNotes(keeper, filter);
  expect(first).toHaveLength(archivePageSize + 1);
  const edge = first[archivePageSize - 1];
  const second = await listNotes(keeper, {
    ...filter,
    before: edge.createdAt.toISOString() + "|" + edge.id,
  });
  expect(
    [...first.slice(0, archivePageSize), ...second].map((note) => note.id),
  ).toEqual(
    notes
      .filter((note) => note.createdById === keeper.id)
      .map((note) => note.id)
      .sort()
      .reverse(),
  );
});

it("rolls back failed issuance and serializes twenty full confirmations", async () => {
  const keeper = await db.user.create({
    data: {
      name: "test",
      username: "09000000000",
      pinHash: "unused",
      role: "KEEPER",
    },
  });
  const admin = await db.user.create({
    data: {
      name: "admin",
      username: "09000000001",
      pinHash: "unused",
      role: "ADMIN",
    },
  });
  const customer = await db.customer.create({ data: { nameAr: "عميل" } });
  const product = await db.product.create({ data: { displayName: "صنف" } });
  const fields = {
    customerId: customer.id,
    lines: [{ productId: product.id, quantity: 2 }],
  };
  const drafts = await Promise.all(
    Array.from({ length: 20 }, () => createDraft(keeper, fields)),
  );
  const key = drafts[0].id;
  const counter = () => db.noteCounter.findUniqueOrThrow({ where: { id: 1 } });
  const start = await counter();
  await expect(
    confirmNote(keeper, key, "2000-01-01T00:00:00.000Z"),
  ).rejects.toBeInstanceOf(NoteConflict);
  vi.mocked(renderNotePdf).mockRejectedValueOnce(Error("render failed"));
  await expect(confirmNote(keeper, key)).rejects.toThrow("render failed");
  expect(await counter()).toEqual(start);
  expect(await getNote(keeper, key)).toMatchObject({
    status: "DRAFT",
    pdfPath: null,
    number: null,
  });
  const issued = await Promise.all(
    drafts.map((note) => confirmNote(keeper, note.id)),
  );
  expect(issued.map((n) => n.number!).sort((a, b) => a - b)).toEqual(
    Array.from({ length: 20 }, (_, i) => (start.nextNumber ?? 973) + i),
  );
  expect(await readFile(issued[0].pdfPath!, "utf8")).toBe("%PDF-test");
  const persisted = await db.issueNote.findUniqueOrThrow({
    where: { id: issued[0].id },
  });
  expect(persisted.pdfPath).toBe(issued[0].pdfPath);
  expect(renderNotePdf).toHaveBeenCalledWith(
    expect.objectContaining({
      number: issued[0].number,
      customerName: customer.nameAr,
    }),
  );
  expect(issued[0].date.toISOString().slice(0, 10)).toBe(
    new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Cairo" }).format(
      new Date(),
    ),
  );
  await expect(updateDraft(keeper, key, fields)).rejects.toBeInstanceOf(
    NoteConflict,
  );
  await expect(confirmNote(keeper, key)).rejects.toBeInstanceOf(NoteConflict);
  await expect(voidNote(keeper, key, "خطأ")).rejects.toBeInstanceOf(Denied);
  const ownNote = issued[1];
  const otherKeeper = await db.user.create({
    data: {
      name: "other",
      username: "other-keeper",
      pinHash: "unused",
      role: "KEEPER",
    },
  });
  await expect(
    supersedeNote(otherKeeper, ownNote.id, fields, "تصحيح"),
  ).rejects.toMatchObject({ code: "P2025" });
  const keeperRevision = await supersedeNote(
    keeper,
    ownNote.id,
    {
      ...fields,
      lines: [{ productId: product.id, quantity: 3 }],
    },
    "تصحيح",
  );
  expect(keeperRevision).toMatchObject({
    number: ownNote.number,
    version: 2,
    supersedesId: ownNote.id,
    status: "CONFIRMED",
    lines: [expect.objectContaining({ quantity: 3 })],
  });
  expect(archiveStatus(await getNote(keeper, ownNote.id))).toBe("SUPERSEDED");
  await expect(
    supersedeNote(keeper, ownNote.id, fields, "تصحيح"),
  ).rejects.toBeInstanceOf(NoteConflict);
  const before = await counter();
  const revision = await supersedeNote(admin, key, fields, "تصحيح");
  expect(revision).toMatchObject({
    number: issued[0].number,
    version: 2,
    supersedesId: key,
    status: "CONFIRMED",
  });
  expect(await counter()).toEqual(before);
  expect(archiveStatus(await getNote(admin, key))).toBe("SUPERSEDED");
  expect(
    (
      await listNotes(admin, {
        status: "CONFIRMED",
        q: String(revision.number),
        productId: product.id,
      })
    ).map((n) => n.id),
  ).toEqual([revision.id]);
  await expect(getNote(keeper, revision.id)).rejects.toMatchObject({
    code: "P2025",
  });
  expect(
    (await listNotes(admin, { status: "SUPERSEDED" })).map((n) => n.id),
  ).toContain(key);
  await expect(voidNote(admin, key, "خطأ")).rejects.toBeInstanceOf(
    NoteConflict,
  );
  await expect(voidNote(admin, revision.id, " ")).rejects.toThrow();
  expect(await voidNote(admin, revision.id, "خطأ")).toMatchObject({
    status: "VOIDED",
    voidReason: "خطأ",
  });
  expect(await duplicateNote(keeper, key)).toMatchObject({
    number: null,
    status: "DRAFT",
    version: 1,
  });

  const next = (await counter()).nextNumber!;
  expect(await nextNoteNumber()).toBe(next);
  const requested = next + 10;
  const [first, second] = await Promise.all([
    createDraft(keeper, fields),
    createDraft(keeper, fields),
  ]);
  for (const rejected of [next - 1, next]) {
    await expect(
      confirmNote(keeper, first.id, undefined, rejected),
    ).rejects.toMatchObject({ nextNumber: next });
  }
  vi.mocked(renderNotePdf).mockRejectedValueOnce(Error("render failed"));
  await expect(
    confirmNote(keeper, first.id, undefined, requested),
  ).rejects.toThrow("render failed");
  expect(await nextNoteNumber()).toBe(next);
  const attempts = await Promise.allSettled(
    [first, second].map((draft) =>
      confirmNote(keeper, draft.id, undefined, requested),
    ),
  );
  const failedIndex = attempts.findIndex(
    (attempt) => attempt.status === "rejected",
  );
  expect(
    attempts.filter((attempt) => attempt.status === "fulfilled"),
  ).toHaveLength(1);
  expect(attempts[failedIndex]).toMatchObject({
    status: "rejected",
    reason: expect.any(NoteNumberTooLow),
  });
  expect((await counter()).nextNumber).toBe(requested + 1);
  const pending = [first, second][failedIndex];
  expect(await getNote(keeper, pending.id)).toMatchObject({ status: "DRAFT" });
  expect(await confirmNote(keeper, pending.id)).toMatchObject({
    number: requested + 1,
  });
}, 120000);

it("serializes 30 alternating templates on the same counter", async () => {
  const actor = await db.user.create({
    data: { username: "shared_counter", name: "Keeper", role: "KEEPER" },
  });
  const customer = await db.customer.create({
    data: { nameAr: "mixed templates" },
  });
  const arabic = await db.product.create({ data: { displayName: "قياسي" } });
  const english = await db.product.create({
    data: { displayName: "Illustrated" },
  });
  const input = (p: typeof arabic) => ({
    customerId: customer.id,
    template: p.id === english.id ? "ENGLISH_PICTURE" : "ARABIC_STANDARD",
    lines: [{ productId: p.id, quantity: 1 }],
  });
  const drafts = await Promise.all(
    Array.from({ length: 30 }, (_, i) =>
      createDraft(actor, input(i % 2 ? english : arabic)),
    ),
  );
  const start = await nextNoteNumber();
  const issued = await Promise.all(drafts.map((d) => confirmNote(actor, d.id)));
  expect(issued.map((n) => n.number!).sort((a, b) => a - b)).toEqual(
    drafts.map((_, i) => start + i),
  );
  expect(issued.map((n) => n.template)).toEqual(drafts.map((d) => d.template));
  await expect(
    updateDraft(actor, issued[0].id, input(english)),
  ).rejects.toBeInstanceOf(NoteConflict);
  const revision = await supersedeNote(
    actor,
    issued[0].id,
    input(english),
    "change template",
  );
  expect(revision).toMatchObject({
    number: issued[0].number,
    template: "ENGLISH_PICTURE",
  });
  expect((await getNote(actor, issued[0].id)).template).toBe("ARABIC_STANDARD");
  expect(await nextNoteNumber()).toBe(start + 30);
}, 120000);
