import { expect, it, vi } from "vitest";
import { execFile } from "node:child_process";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { promisify } from "node:util";
import { groqExtractor } from "@/ai/groq";
import { db } from "@/server/db";
import { changeCatalog } from "@/server/catalog";
import {
  createDraft,
  duplicateNote,
  englishLines,
  NoteConflict,
} from "@/server/notes";
import { Denied } from "@/server/permissions";
import { ProductSetConflict } from "@/server/product-sets";
import { processVoice } from "@/server/voice";
import { loadAiContext } from "@/server/ai-catalog";

it("uses the first active customer default in selection order and allows clearing it", async () => {
  const owner = await db.user.create({
    data: { username: "default_owner", name: "Owner", role: "OWNER" },
  });
  const customer = await db.customer.create({ data: { nameAr: "شركة الورد" } });
  const other = await db.customer.create({ data: { nameAr: "شركة النخيل" } });
  const fields = {
    displayName: "مقعد الورد",
    aliases: [],
    category: null,
    defaultCustomerId: customer.id,
  };
  const id = await changeCatalog(owner, { kind: "product", fields });
  const set = await changeCatalog(owner, {
    kind: "product",
    fields: {
      ...fields,
      displayName: "مجموعة الورد",
      defaultCustomerId: other.id,
      singleLineSet: true,
      components: [{ pieceId: id, quantity: 2 }],
    },
  });
  const piece = { productId: id, level: "GREEN" };
  const group = { ...piece, sourceSetId: set };
  const context = await loadAiContext();
  expect(context.defaultCustomerFor([piece, group])?.id).toBe(customer.id);
  expect(context.defaultCustomerFor([group, piece])?.id).toBe(other.id);
  expect(
    context.defaultCustomerFor([{ ...piece, level: "YELLOW" }]),
  ).toBeUndefined();
  const extractor = vi.spyOn(groqExtractor, "extract").mockResolvedValue({
    tokens: 0,
    draft: {
      customerId: null,
      customerText: "",
      lines: [
        {
          productId: set,
          spokenText: "مجموعة الورد",
          quantity: 2,
          quantityText: "٢",
          confidence: 1,
          remarks: "فرع المعادي",
        },
      ],
    },
  });
  try {
    const result = await processVoice(
      owner,
      "٢ مجموعة الورد فرع المعادي",
      () => {},
    );
    expect(result.draft.customer.customerId).toBe(other.id);
    expect(result.draft.lines).toMatchObject([
      { productId: set, quantity: 2, level: "GREEN", remarks: "فرع المعادي" },
    ]);
  } finally {
    extractor.mockRestore();
  }
  await changeCatalog(owner, {
    kind: "state",
    entity: "customer",
    operation: "archive",
    id: other.id,
  });
  await expect(
    changeCatalog(owner, {
      kind: "product",
      id,
      fields: { ...fields, defaultCustomerId: other.id },
    }),
  ).rejects.toBeInstanceOf(ProductSetConflict);
  expect((await loadAiContext()).defaultCustomerFor([group, piece])?.id).toBe(
    customer.id,
  );
  await changeCatalog(owner, {
    kind: "product",
    id,
    fields: { ...fields, defaultCustomerId: null },
  });
  expect((await loadAiContext()).defaultCustomerFor([piece])).toBeUndefined();
});

it("resolves each composition and reuses the stored pieces when an offline draft retries", async () => {
  const owner = await db.user.create({
    data: { username: "product_set_owner", name: "Owner", role: "OWNER" },
  });
  const keeper = await db.user.create({
    data: { username: "product_set_keeper", name: "Keeper", role: "KEEPER" },
  });
  const customer = await db.customer.create({
    data: { nameAr: "عميل الأطقم" },
  });
  const sofa = await db.product.create({
    data: { displayName: "أريكة الموكا" },
  });
  const chair = await db.product.create({
    data: { displayName: "فوتيه الموكا" },
  });
  const mocha = {
    displayName: "أنتريه موكا",
    aliases: ["طقم الموكا"],
    category: null,
    components: [
      { pieceId: sofa.id, quantity: 1 },
      { pieceId: chair.id, quantity: 2 },
    ],
  };
  const amber = {
    displayName: "أنتريه العنبر",
    aliases: [],
    category: null,
    components: [{ pieceId: sofa.id, quantity: 2 }],
  };
  await expect(
    changeCatalog(keeper, { kind: "product", fields: mocha }),
  ).rejects.toBeInstanceOf(Denied);
  const first = await changeCatalog(owner, { kind: "product", fields: mocha });
  const second = await changeCatalog(owner, { kind: "product", fields: amber });
  const whole = await createDraft(keeper, {
    customerId: customer.id,
    lines: [{ productId: first, quantity: 2, recipientName: "منى" }],
  });
  expect(whole.unmatchedLines).toHaveLength(0);
  expect((await duplicateNote(keeper, whole.id)).lines).toMatchObject([
    { productId: first, quantity: 2, sourceSetId: null },
  ]);
  expect(await englishLines(db, whole.lines)).toEqual([
    {
      productNameEn: mocha.displayName,
      quantity: 2,
      recipientName: "منى",
      pictures: [],
    },
  ]);
  await expect(
    changeCatalog(owner, {
      kind: "state",
      entity: "product",
      id: chair.id,
      operation: "archive",
    }),
  ).rejects.toBeInstanceOf(ProductSetConflict);
  await expect(
    createDraft(keeper, {
      customerId: customer.id,
      lines: [{ productId: first, quantity: 1.5 }],
    }),
  ).rejects.toBeInstanceOf(NoteConflict);
  const transcript = "عميل الأطقم ٢ طقم الموكا وأنتريه العنبر وفوتيه الموكا";
  const extractor = vi.spyOn(groqExtractor, "extract").mockResolvedValue({
    tokens: 0,
    draft: {
      customerId: customer.id,
      customerText: customer.nameAr,
      lines: [
        { productId: first, spokenText: "طقم الموكا", quantity: 2 },
        { productId: second, spokenText: amber.displayName, quantity: 1 },
        { productId: chair.id, spokenText: chair.displayName, quantity: 1 },
      ].map((line) => ({
        ...line,
        quantityText: String(line.quantity),
        confidence: 1,
        remarks: "المدخل",
      })),
    },
  });
  try {
    const result = await processVoice(keeper, transcript, () => {});
    expect(
      result.draft.lines.map(({ productId, quantity, remarks }) => [
        productId,
        quantity,
        remarks,
      ]),
    ).toEqual([
      [sofa.id, 2, "المدخل"],
      [chair.id, 4, "المدخل"],
      [sofa.id, 2, "المدخل"],
      [chair.id, 1, "المدخل"],
    ]);
    await changeCatalog(owner, {
      kind: "product",
      id: first,
      fields: {
        ...mocha,
        components: [{ pieceId: chair.id, quantity: 3 }],
      },
    });
    expect(
      await processVoice(keeper, transcript, () => {}, result.recordingId),
    ).toEqual(result);
    expect(extractor).toHaveBeenCalledTimes(1);
  } finally {
    extractor.mockRestore();
  }
});

it("dry-runs and reapplies the approved catalogue mapping without changing a historical note", async () => {
  const owner = await db.user.create({
    data: { username: "product_set_migration", name: "Owner", role: "OWNER" },
  });
  const customer = await db.customer.create({ data: { nameAr: "عميل قديم" } });
  const legacy = await db.product.create({ data: { displayName: "طقم زان" } });
  const piece = await db.product.create({ data: { displayName: "كرسي زان" } });
  const pdf = Buffer.from("historical-pdf");
  const history = {
    lines: { orderBy: { position: "asc" } },
    pdf: true,
  } as const;
  const draft = await db.issueNote.create({
    data: {
      date: new Date("2001-01-01"),
      createdById: owner.id,
      customerId: customer.id,
      lines: { create: { productId: legacy.id, quantity: 2, position: 0 } },
      pdf: { create: { bytes: pdf, byteSize: pdf.length } },
    },
    select: { id: true },
  });
  const before = await db.issueNote.update({
    where: { id: draft.id },
    data: { number: 50100, status: "CONFIRMED" },
    include: history,
  });
  const dir = await mkdtemp(join(tmpdir(), "set-mapping-"));
  try {
    const file = join(dir, "mapping.json");
    await writeFile(
      file,
      JSON.stringify([
        {
          fields: {
            displayName: legacy.displayName,
            aliases: [],
            components: [{ pieceId: piece.id, quantity: 4 }],
          },
          legacyProductIds: [legacy.id],
        },
      ]),
    );
    const run = async (...args: string[]) => {
      const { stdout } = await promisify(execFile)(process.execPath, [
        "--import",
        "tsx",
        "scripts/backfill-product-sets.ts",
        file,
        owner.username,
        ...args,
      ]);
      return JSON.parse(stdout) as {
        dryRun: boolean;
        results: { action: string; retired: string[] }[];
      };
    };
    expect(await run()).toMatchObject({
      dryRun: true,
      results: [{ action: "create", retired: [legacy.id] }],
    });
    expect(
      await db.product.findUniqueOrThrow({ where: { id: legacy.id } }),
    ).toMatchObject({ active: true });
    expect(await run("--apply")).toMatchObject({
      dryRun: false,
      results: [{ action: "create", retired: [legacy.id] }],
    });
    expect(await run("--apply")).toMatchObject({
      dryRun: false,
      results: [{ action: "existing", retired: [] }],
    });
    expect(
      await db.issueNote.findUniqueOrThrow({
        where: { id: before.id },
        include: history,
      }),
    ).toEqual(before);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}, 40_000);
