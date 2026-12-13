import { expect, it, vi } from "vitest";
import { db } from "@/server/db";
import { changeCatalog } from "@/server/catalog";
import { listCatalog } from "@/server/catalog-list";
import { loadAiContext } from "@/server/ai-catalog";
import { match } from "@/ai/matching";
import {
  noteCatalog,
  createDraft,
  updateDraft,
  confirmNote,
  NoteConflict,
  duplicateNote,
} from "@/server/notes";
import { imageStore } from "@/server/images";
import { readFile } from "node:fs/promises";
import { readPdf } from "@/server/pdf-storage";
import { renderNotePdf } from "@/pdf/render-note-pdf";
import { sample } from "../../scripts/pdf-sample-data";
import { summarize } from "@/server/reports/aggregate";

const english = "ENGLISH_PICTURE",
  arabic = "ARABIC_STANDARD";
it("scopes search, AI candidates, manual selection and changes to saved drafts", async () => {
  const owner = await db.user.create({
    data: { username: "template_owner", name: "Owner", role: "OWNER" },
  });
  const customer = await db.customer.create({
    data: { nameAr: "template buyer", defaultTemplate: english },
  });
  const fields = {
    nameAr: "كرسي خاص",
    aliases: ["shared alias"],
    category: null,
  };
  await expect(
    changeCatalog(owner, {
      kind: "product",
      fields: { ...fields, catalog: english, nameEn: "  " },
    }),
  ).rejects.toMatchObject({ name: "ZodError" });
  for (const nameEn of [null, "  ", "\t"])
    await expect(
      db.product.create({ data: { ...fields, catalog: english, nameEn } }),
    ).rejects.toThrow();
  const en = await changeCatalog(owner, {
    kind: "product",
    fields: { ...fields, catalog: english, nameEn: "Special Chair" },
  });
  const ar = await changeCatalog(owner, { kind: "product", fields });
  for (const [template, id, excluded] of [
    [english, en, ar],
    [arabic, ar, en],
  ] as const) {
    expect(
      (await listCatalog(owner, "product", "shared alias", template)).map(
        (row) => row.id,
      ),
    ).toEqual([id]);
    const manual = await noteCatalog(owner, template);
    expect(manual.products.map((row) => row.id)).not.toContain(excluded);
    const { catalog } = await loadAiContext(db, template);
    const mirrored = match("shared alias", excluded, catalog.products);
    expect(mirrored.id).toBeNull();
    expect(mirrored.candidates.map((row) => row.id)).not.toContain(excluded);
    expect(match("shared alias", undefined, catalog.products).id).toBe(id);
  }
  const input = {
    customerId: customer.id,
    lines: [{ productId: en, quantity: 2, recipientName: "منى" }],
  };
  const draft = await createDraft(owner, input);
  expect(draft.template).toBe(english);
  const switched = await updateDraft(owner, draft.id, { template: arabic });
  expect(switched.lines).toEqual(draft.lines);
  expect(switched.unmatchedLines).toEqual(switched.lines);
  expect(switched.lines[0]).toMatchObject(input.lines[0]);
  await expect(confirmNote(owner, draft.id)).rejects.toBeInstanceOf(
    NoteConflict,
  );
  expect(await duplicateNote(owner, draft.id)).toMatchObject({
    template: arabic,
    lines: input.lines,
  });
  expect(
    (await updateDraft(owner, draft.id, { ...input, template: english }))
      .unmatchedLines,
  ).toHaveLength(0);
  const store = imageStore()!;
  const fetchPicture = vi
    .spyOn(store, "fetchForPdf")
    .mockRejectedValueOnce(Error("missing"))
    .mockResolvedValueOnce(
      await readFile("tests/fixtures/en-picture/image7.png"),
    );
  await db.productImage.createMany({
    data: [2, 1].map((position) => ({
      productId: en,
      position,
      version: 1,
      width: 224,
      height: 182,
      cloudinaryPublicId: "test/special-chair-" + position,
    })),
  });
  const confirmed = await confirmNote(owner, draft.id);
  expect(
    fetchPicture.mock.calls.map(([image]) => image.cloudinaryPublicId),
  ).toEqual(["test/special-chair-1", "test/special-chair-2"]);
  fetchPicture.mockRestore();
  expect(confirmed.status).toBe("CONFIRMED");
  expect(
    Buffer.from((await readPdf(confirmed))!)
      .subarray(0, 5)
      .toString(),
  ).toBe("%PDF-");
}, 30000);

it("validates both templates before rendering", async () => {
  await expect(
    renderNotePdf({ ...sample, template: english, lines: [] }),
  ).rejects.toMatchObject({ name: "ZodError" });
  await expect(
    renderNotePdf({ ...sample, template: arabic, number: -1 }),
  ).rejects.toMatchObject({ name: "ZodError" });
});
it("splits daily notes and units after excluding superseded and voided notes", () => {
  const day = "2026-12-13",
    item = { id: "1", nameAr: "a" };
  const note = {
    id: "a",
    date: new Date(day),
    number: 12,
    customer: item,
    lines: [{ product: item, quantity: 2, remarks: null }],
    status: "CONFIRMED",
    successor: null,
  };
  const report = summarize(
    { from: day, to: day },
    [
      note,
      { ...note, template: english },
      { ...note, status: "VOIDED" },
      { ...note, successor: { status: "CONFIRMED" } },
    ],
    [],
  );
  expect(report.days[0].byTemplate).toEqual({
    ARABIC_STANDARD: { notes: 1, units: 2 },
    ENGLISH_PICTURE: { notes: 1, units: 2 },
  });
});
