import { afterAll, it, expect, vi } from "vitest";
import { execFileSync } from "node:child_process";
import { readFile } from "node:fs/promises";
import { PNG } from "pngjs";
import pixelmatch from "pixelmatch";
import { getDocument } from "pdfjs-dist/legacy/build/pdf.mjs";
import { db } from "@/server/db";
import { changeCatalog } from "@/server/catalog";
import { signUpload, imageStore, missingProducts } from "@/server/images";
import { FakeImageStore } from "@/server/images/store";
import {
  createDraft,
  duplicateNote,
  confirmNote,
  englishLines,
  listNotes,
  NoteConflict,
  voidNote,
  supersedeNote,
} from "@/server/notes";
import { loadAiContext } from "@/server/ai-catalog";
import { parseVoice } from "@/ai/pipeline";
import { fixtureProviders } from "@/ai/fixture-provider";
import { renderEnglishPicturePdf } from "@/pdf/templates/english-picture";
import { closeChromium } from "@/pdf/chromium";
import { berlin } from "../fixtures/voice/sets";
import { sampleEnglish } from "../fixtures/en-picture/samples";
import { hasPoppler } from "../../scripts/pdf-comparison";
import { loadReport } from "@/server/reports";
import { csv } from "@/server/reports/export";
import { matchFile } from "@/lib/images";
// Other test files assert an uninterrupted sequence on the shared counter.
vi.mock("@/server/counter", async (original) => ({
  ...(await original<typeof import("@/server/counter")>()),
  allocateNumber: async () => 810004,
}));
afterAll(closeChromium, 60000);
const catalog = "ENGLISH_PICTURE";
async function register() {
  const owner = await db.user.create({
    data: { role: "OWNER", name: "Owner", username: "set_pdf_owner" },
  });
  const customer = await db.customer.create({
    data: { nameAr: "CARPITURE sets", defaultTemplate: catalog },
  });
  const sample = await sampleEnglish(1004);
  const store = imageStore() as FakeImageStore;
  const components: { pieceId: string; quantity: number }[] = [];
  for (const [i, [nameEn, nameAr]] of berlin.entries()) {
    const pieceId = await changeCatalog(owner, {
      kind: "product",
      fields: { nameEn, nameAr, catalog, category: null, aliases: [nameAr] },
    });
    components.push({ pieceId, quantity: 1 });
    const key = "sets/" + pieceId;
    store.files.set(
      key,
      Buffer.from(sample.lines[i].pictures![0]!.split(",")[1], "base64"),
    );
    await db.productImage.create({
      data: {
        productId: pieceId,
        position: 1,
        width: 100,
        height: 100,
        version: 1,
        cloudinaryPublicId: key,
      },
    });
  }
  const fields = {
    nameEn: "New Berlin",
    nameAr: "ركنة نيو برلين",
    catalog,
    aliases: ["ركنة برلين"],
    components,
    category: null,
  } as const;
  const set = await changeCatalog(owner, {
    kind: "product",
    fields: { ...fields, aliases: [...fields.aliases] },
  });
  const context = await loadAiContext(db, catalog, true);
  const { draft } = await parseVoice(
    "اذن ركنة نيو برلين",
    context.catalog,
    fixtureProviders(context.catalog),
  );
  const lines = draft.lines.map(
    ({ productId, quantity, sourceSetId, setGroupId }) => ({
      productId: productId!,
      quantity,
      sourceSetId,
      setGroupId,
      recipientName: null,
    }),
  );
  return {
    owner,
    fields: { ...fields, aliases: [...fields.aliases] },
    customer,
    set,
    sample,
    lines,
  };
}
async function checkRaster(bytes: Buffer) {
  const expected = PNG.sync.read(
    await readFile("tests/fixtures/en-picture/1004.png"),
  );
  const actual = PNG.sync.read(
    execFileSync("pdftoppm", ["-r", "150", "-png", "-singlefile", "-"], {
      input: bytes,
      maxBuffer: 16000000,
    }),
  );
  expect([actual.width, actual.height]).toEqual([
    expected.width,
    expected.height,
  ]);
  // Only the inside of the sixth Item cell. Keep all four rules under test.
  PNG.bitblt(expected, actual, 152, 1105, 296, 132, 152, 1105);
  const pct =
    (100 *
      pixelmatch(
        expected.data,
        actual.data,
        null,
        expected.width,
        expected.height,
        { includeAA: false, threshold: 0.1 },
      )) /
    (expected.width * expected.height);
  console.log("1004 set, masked", pct, "%");
  expect(pct).toBeLessThan(0.3);
}
it("registers reusable pieces, compares Word 1004 and preserves issued names after relinking", async () => {
  const { owner, fields, customer, set, sample, lines } = await register();
  expect(lines.map((l) => l.productId)).toEqual(
    fields.components.map((c) => c.pieceId),
  );
  expect(new Set(lines.map((l) => l.setGroupId)).size).toBe(1);
  expect(lines.every((l) => l.sourceSetId === set)).toBe(true);
  const data = await englishLines(db, lines);
  for (const count of [1, 2]) {
    const pdf = await renderEnglishPicturePdf({
      ...sample,
      lines: count === 1 ? data : [...data, ...data],
    });
    if (count === 1 && hasPoppler()) await checkRaster(pdf);
    const task = getDocument({ data: new Uint8Array(pdf) });
    try {
      const doc = await task.promise;
      expect(doc.numPages).toBe(count);
      for (let page = 1; page <= count; page++) {
        const text = (await (await doc.getPage(page)).getTextContent()).items
          .map((i) => ("str" in i ? i.str : ""))
          .join("")
          .replace(/\s/g, "");
        for (const [name] of berlin)
          expect(text).toContain("NewBerlin–" + name.replace(/\s/g, ""));
      }
    } finally {
      await task.destroy();
    }
  }
  const long = await renderEnglishPicturePdf({
    ...sample,
    lines: [
      {
        ...data[0],
        productNameEn: "New Berlin ".repeat(8),
        printedPieceName: "Right Arm ".repeat(6) + "Tail",
        recipientName: "منى",
      },
    ],
  });
  const task = getDocument({ data: new Uint8Array(long) });
  try {
    const doc = await task.promise;
    expect(doc.numPages).toBe(1);
    const text = (await (await doc.getPage(1)).getTextContent()).items
      .map((i) => ("str" in i ? i.str : ""))
      .join("")
      .normalize("NFKC");
    expect(text).toContain("Tail");
    expect(text).toMatch(/منى|ىنم/);
  } finally {
    await task.destroy();
  }
  const input = { customerId: customer.id, lines };
  await expect(
    createDraft(owner, {
      ...input,
      lines: [{ ...lines[0], sourceSetId: lines[0].productId }],
    }),
  ).rejects.toBeInstanceOf(NoteConflict);
  await expect(
    changeCatalog(owner, {
      kind: "state",
      entity: "product",
      id: lines[0].productId,
      operation: "archive",
    }),
  ).rejects.toThrow();
  expect((await missingProducts(owner)).some((p) => p.id === set)).toBe(false);
  await expect(
    signUpload(owner, set, { mime: "image/png", bytes: 123 }),
  ).rejects.toMatchObject({ status: 404 });
  expect(
    matchFile("New Berlin - Chair.jpg", [
      {
        id: "a",
        nameEn: "Chair",
        pictureFileName: null,
        count: 0,
        printedNames: ["New Berlin – Chair"],
      },
    ]),
  ).toHaveLength(1);
  const draft = await createDraft(owner, input);
  const note = await confirmNote(owner, draft.id);
  expect((await duplicateNote(owner, note.id)).lines).toMatchObject(lines);
  const revised = await supersedeNote(owner, note.id, input, "revision");
  expect(revised.lines).toMatchObject(lines);
  await changeCatalog(owner, {
    kind: "product",
    id: set,
    fields: {
      ...fields,
      nameEn: "Changed set",
      components: fields.components.slice(1),
    },
  });
  await db.product.update({
    where: { id: lines[0].productId },
    data: { nameEn: "Changed piece" },
  });
  const first = await db.noteLine.findUniqueOrThrow({
    where: { id: revised.lines[0].id },
    include: { product: { include: { images: true } } },
  });
  expect(first).toMatchObject({
    printedMainName: "New Berlin",
    printedPieceName: "Right Arm Module",
    sourceSetId: set,
  });
  expect(first.product.images).toHaveLength(1);
  for (const q of ["Right Arm Module", "New Berlin"])
    expect((await listNotes(owner, { q })).map((n) => n.id)).toContain(
      revised.id,
    );
  const day = revised.date.toISOString().slice(0, 10);
  const report = await loadReport({ from: day, to: day }, undefined, catalog);
  expect(report.products).toContainEqual(
    expect.objectContaining({ units: 7, notes: 1 }),
  );
  expect(csv(report)).toContain('"New Berlin","Right Arm Module"');
  expect((await voidNote(owner, revised.id, "test")).lines).toMatchObject(
    lines,
  );
}, 60000);
