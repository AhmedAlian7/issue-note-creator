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
it("shares search, AI candidates and selections across designs", async () => {
  const owner = await db.user.create({
    data: { username: "template_owner", name: "Owner", role: "OWNER" },
  });
  const customer = await db.customer.create({
    data: { nameAr: "template buyer", defaultTemplate: english },
  });
  const fields = {
    displayName: "كرسي خاص",
    aliases: ["shared alias"],
    category: null,
  };
  await expect(
    changeCatalog(owner, {
      kind: "product",
      fields: { ...fields, displayName: " " },
    }),
  ).rejects.toMatchObject({ name: "ZodError" });
  const en = await changeCatalog(owner, {
    kind: "product",
    fields: { ...fields, displayName: "Special Chair" },
  });
  const ar = await changeCatalog(owner, { kind: "product", fields });
  expect(
    (await listCatalog(owner, "product", "shared alias")).map((row) => row.id),
  ).toEqual(expect.arrayContaining([en, ar]));
  expect((await noteCatalog(owner)).products.map((row) => row.id)).toEqual(
    expect.arrayContaining([en, ar]),
  );
  for (const design of [english, arabic] as const) {
    const { catalog } = await loadAiContext(db, design);
    expect(match("shared alias", undefined, catalog.products).level).toBe(
      "YELLOW",
    );
    expect(match("Special Chair", undefined, catalog.products).id).toBe(en);
    expect(match("كرسي خاص", undefined, catalog.products).id).toBe(ar);
  }
  const input = {
    customerId: customer.id,
    lines: [{ productId: en, quantity: 2, recipientName: "منى" }],
  };
  const draft = await createDraft(owner, input);
  expect(draft.template).toBe(english);
  const switched = await updateDraft(owner, draft.id, { template: arabic });
  expect(switched.lines).toEqual(draft.lines);
  expect(switched.unmatchedLines).toHaveLength(0);
  expect(switched.lines[0]).toMatchObject(input.lines[0]);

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
it("combines daily notes and units after excluding superseded and voided notes", () => {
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
  expect(report.days[0]).toMatchObject({ notes: 2, units: 4 });
  expect(report.products).toEqual([{ name: "a", notes: 2, units: 4 }]);
});
