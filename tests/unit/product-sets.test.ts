import { expect, it, vi } from "vitest";
import { execFile } from "node:child_process";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { promisify } from "node:util";
import { groqExtractor } from "@/ai/groq";
import { db } from "@/server/db";
import { changeCatalog } from "@/server/catalog";
import { createDraft, NoteConflict } from "@/server/notes";
import { Denied } from "@/server/permissions";
import { ProductSetConflict } from "@/server/product-sets";
import { processVoice } from "@/server/voice";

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
      lines: [{ productId: first, quantity: 1 }],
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
