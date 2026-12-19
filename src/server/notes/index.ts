import { defaults, thresholds } from "@/ai/contracts";
import type { NoteTemplate } from "@/generated/prisma/enums";
import { saveConfirmationJob } from "@/server/reports/confirmation";
import { randomUUID } from "node:crypto";
import { resolve } from "node:path";
import {
  draftUpdate,
  draftTimestamp,
  id,
  noteInput,
  reasonInput,
} from "@/lib/inputs";
import { filters } from "@/lib/note-filters";
import { renderArabicPdf } from "@/pdf/arabic-standard";
import { renderNotePdf } from "@/pdf/render-note-pdf";
import { db, type Prisma } from "../db";
import { company } from "@/lib/report-config";
import { imageStore, pictures, productPicturesForPdf } from "../images";
import { allocateNumber } from "../counter";
import { audit } from "../audit";
import { authorize, type Actor } from "../permissions";
import { removePdfFile, savePdf } from "../pdf-storage";
import { componentSelect, reviewComponents } from "../product-sets";

type Tx = Prisma.TransactionClient;
const detail = {
  customer: true,
  successor: { select: { id: true, status: true } },
  lines: { orderBy: { position: "asc" }, include: { product: true } },
  pdf: { select: { byteSize: true } },
} as const;
type Note = Prisma.IssueNoteGetPayload<{ include: typeof detail }>;
type TelegramConfirmation = {
  source: "TELEGRAM";
  telegramUserId: number;
  fields: unknown;
  checkpoint: (tx: Tx, noteId: string) => Promise<void>;
};
export class NoteConflict extends Error {}
const cairo = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Africa/Cairo",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});
const today = () => new Date(cairo.format(new Date()) + "T00:00:00Z");
const scope = (actor: Actor) =>
  actor.role === "KEEPER" ? { createdById: actor.id } : {};
export function archiveStatus(note: {
  status: Note["status"];
  successor: Pick<NonNullable<Note["successor"]>, "status"> | null;
}) {
  return note.status === "CONFIRMED" &&
    note.successor &&
    note.successor.status !== "DRAFT"
    ? "SUPERSEDED"
    : note.status;
}
async function find(tx: Tx, actor: Actor, key: string, lock = false) {
  const noteId = id.parse(key);
  if (lock)
    await tx.$queryRaw`SELECT id FROM "IssueNote" WHERE id=${noteId} FOR UPDATE`;
  return tx.issueNote.findFirstOrThrow({
    where: { id: noteId, ...scope(actor) },
    include: detail,
  });
}
function reviewed(note: Note) {
  return {
    ...note,
    unmatchedLines: note.lines.filter(
      (l) =>
        l.product.kind === "SET" &&
        (!l.product.active || !Number.isInteger(l.quantity) || l.sourceSetId),
    ),
  };
}
type Origin = {
  productId: string;
  quantity: number;
  sourceSetId?: string | null;
  setGroupId?: string | null;
};
async function validateOrigins(tx: Tx, lines: Origin[]) {
  const groups = new Map<string, string>();
  for (const { sourceSetId, setGroupId } of lines) {
    if (!sourceSetId && !setGroupId) continue;
    if (
      !sourceSetId ||
      !setGroupId ||
      (groups.has(setGroupId) && groups.get(setGroupId) !== sourceSetId)
    )
      throw new NoteConflict();
    groups.set(setGroupId, sourceSetId);
  }
  // A direct SET product is one row. Only expanded pieces carry group metadata.
  const sets = await tx.product.findMany({
    where: {
      id: { in: [...groups.values(), ...lines.map((l) => l.productId)] },
      kind: "SET",
    },
    select: {
      id: true,
      active: true,
      displayName: true,
      components: {
        where: {
          piece: { active: true, kind: "PIECE" },
        },
        select: { pieceId: true },
      },
    },
  });
  const names = new Map<string, string>();
  for (const set of sets) {
    if (!set.active || !set.displayName || !set.components.length)
      throw new NoteConflict();
    names.set(set.id, set.displayName);
  }
  for (const line of lines) {
    if (
      names.has(line.productId) &&
      (line.sourceSetId || !Number.isInteger(line.quantity))
    )
      throw new NoteConflict();
    if (
      line.sourceSetId &&
      !sets
        .find((s) => s.id === line.sourceSetId)
        ?.components.some((c) => c.pieceId === line.productId)
    )
      throw new NoteConflict();
  }
  return names;
}
async function fields(tx: Tx, input: unknown, fallback?: NoteTemplate) {
  const data = noteInput.parse(input);
  const template =
    data.template ??
    fallback ??
    (
      await tx.customer.findUniqueOrThrow({
        where: { id: data.customerId },
        select: { defaultTemplate: true },
      })
    ).defaultTemplate;
  await validateOrigins(tx, data.lines);
  return {
    template,
    customerId: data.customerId,
    lines: {
      create: data.lines.map((line, position) => ({ ...line, position })),
    },
  };
}
async function draft(tx: Tx, actor: Actor, input: unknown, previous?: Note) {
  return tx.issueNote.create({
    data: {
      ...(await fields(tx, input, previous?.template)),
      createdById: actor.id,
      date: today(),
      supersedesId: previous?.id,
      version: (previous?.version ?? 0) + 1,
    },
    include: detail,
  });
}
export async function createDraft(actor: Actor, input: unknown) {
  authorize(actor, "note.create");
  return db.$transaction(async (tx) => {
    const note = await draft(tx, actor, input);
    await audit(tx, actor.id, "create", "IssueNote", note.id, undefined, note);
    return reviewed(note);
  });
}
export async function duplicateNote(actor: Actor, key: string) {
  authorize(actor, "note.create");
  return db.$transaction(async (tx) => {
    const source = await find(tx, actor, key, true);
    const note = await draft(tx, actor, {
      template: source.template,
      customerId: source.customerId,
      lines: source.lines.map(
        ({
          productId,
          sourceSetId,
          setGroupId,
          quantity,
          recipientName,
          remarks,
          redRemark,
        }) => ({
          sourceSetId,
          setGroupId,
          productId,
          quantity,
          recipientName,
          remarks,
          redRemark,
        }),
      ),
    });
    await audit(
      tx,
      actor.id,
      "duplicate",
      "IssueNote",
      note.id,
      { sourceId: source.id },
      note,
    );
    return reviewed(note);
  });
}
function requireCurrentDraft(note: Note, expected?: string) {
  const timestamp = draftTimestamp.parse(expected);
  if (
    note.status !== "DRAFT" ||
    (timestamp && timestamp !== note.updatedAt.toISOString())
  )
    throw new NoteConflict();
}
export async function updateDraft(
  actor: Actor,
  key: string,
  input: unknown,
  expected?: string,
) {
  authorize(actor, "note.edit");
  return db.$transaction(async (tx) => {
    const before = await find(tx, actor, key, true);
    requireCurrentDraft(before, expected);
    const changes = draftUpdate.parse(input);
    const data =
      "lines" in changes ? await fields(tx, changes, before.template) : null;
    const note = await tx.issueNote.update({
      where: { id: key },
      data: data
        ? { ...data, lines: { deleteMany: {}, ...data.lines } }
        : { template: changes.template },
      include: detail,
    });
    await audit(tx, actor.id, "edit", "IssueNote", key, before, note);
    return reviewed(note);
  });
}
// A unique file per attempt keeps a failed transaction from removing another issuer's PDF.
async function issueTransaction(
  work: (tx: Tx, pdfPath: string) => Promise<Note>,
) {
  const path = resolve(
    process.env.PDF_STORAGE_DIR || "/data/pdfs",
    randomUUID() + ".pdf",
  );
  try {
    return await db.$transaction((tx) => work(tx, path), {
      maxWait: 180000,
      timeout: 180000,
    });
  } catch (error) {
    await removePdfFile(path);
    throw error;
  }
}
function pictureUri(bytes: Buffer | null) {
  if (!bytes?.length) return null;
  const format = bytes[0] === 137 ? "png" : bytes[0] === 255 ? "jpeg" : "webp";
  return "data:image/" + format + ";base64," + bytes.toString("base64");
}

type PictureLine = Pick<
  Note["lines"][number],
  "productId" | "quantity" | "recipientName"
>;
export async function englishLines(
  tx: Tx,
  lines: (PictureLine & Origin)[],
  original?: Note,
) {
  const sets = original ? null : await validateOrigins(tx, lines);
  const products = await tx.product.findMany({
    where: {
      id: { in: lines.map((line) => line.productId) },
    },
    select: { id: true, displayName: true, images: true },
  });
  const names = new Map(products.map((p) => [p.id, p.displayName]));
  if (!lines.length || lines.some((l) => !names.get(l.productId)))
    throw new NoteConflict();
  const results = await productPicturesForPdf(products, undefined, tx);
  const byProduct = new Map(
    results.map(({ productId, pictures }) => [
      productId,
      pictures.map(pictureUri),
    ]),
  );
  return lines.map((line, i) => ({
    productNameEn:
      original?.lines[i].printedMainName ??
      (line.sourceSetId
        ? (sets?.get(line.sourceSetId) ?? names.get(line.productId)!)
        : names.get(line.productId)!),
    ...(line.sourceSetId
      ? {
          printedPieceName:
            original?.lines[i].printedPieceName ?? names.get(line.productId)!,
        }
      : {}),
    quantity: line.quantity,
    recipientName: line.recipientName,
    pictures: byProduct.get(line.productId) ?? [],
  }));
}

export async function previewNote(actor: Actor, input: unknown) {
  authorize(actor, "note.read");
  const data = noteInput.parse(input);

  const customer = await db.customer.findUniqueOrThrow({
    where: { id: data.customerId },
    select: { nameAr: true },
  });
  if (data.template === "ARABIC_STANDARD") {
    const products = await db.product.findMany({
      where: { id: { in: data.lines.map((l) => l.productId) } },
      select: { id: true, displayName: true },
    });
    const names = new Map(products.map((p) => [p.id, p.displayName]));
    await validateOrigins(db, data.lines);
    return renderArabicPdf({
      number: null,
      date: printDate(today()),
      customerName: customer.nameAr,
      company: company.safeParse(
        (await db.setting.findUnique({ where: { key: "company" } }))?.value,
      ).data,
      lines: data.lines.map((line) => {
        const productName = names.get(line.productId);
        if (!productName) throw new NoteConflict();
        return { ...line, productName };
      }),
    });
  }
  if (data.template !== "ENGLISH_PICTURE") throw new NoteConflict();
  const lines = await englishLines(
    db,
    data.lines.map((l) => ({ ...l, recipientName: l.recipientName ?? null })),
  );
  return renderNotePdf({
    template: data.template,
    customerName: customer.nameAr,
    number: "0000",
    date: printDate(today()),
    lines,
  });
}
function printDate(date: Date) {
  return date.toISOString().slice(0, 10).split("-").reverse().join("/");
}
async function issue(
  tx: Tx,
  note: Note,
  existingNumber: number | null | undefined,
  pdfPath: string,
  requestedNumber?: number,
  original?: Note,
) {
  if (!note.lines.length || reviewed(note).unmatchedLines.length)
    throw new NoteConflict();
  // Finish any remote downloads before locking the shared note counter.
  const lines =
    note.template === "ENGLISH_PICTURE"
      ? await englishLines(tx, note.lines, original)
      : null;
  const pictureIncomplete =
    lines?.some((line) => line.pictures.includes(null)) ?? false;
  if (original && pictureIncomplete) throw new PicturesUnavailable();
  {
    const setNames = lines ? null : await validateOrigins(tx, note.lines);
    const snapshots = note.lines.map((line, i) => ({
      id: line.id,
      main:
        lines?.[i].productNameEn ??
        (line.sourceSetId ? setNames?.get(line.sourceSetId) : undefined) ??
        line.product.displayName,
      piece:
        lines?.[i].printedPieceName ??
        (line.sourceSetId ? line.product.displayName : null),
    }));
    await tx.$executeRaw`UPDATE "NoteLine" l SET "printedMainName" = s.main, "printedPieceName" = s.piece
      FROM jsonb_to_recordset(${JSON.stringify(snapshots)}::jsonb) AS s(id text, main text, piece text)
      WHERE l.id = s.id AND l."noteId" = ${note.id}`;
  }
  const number = existingNumber ?? (await allocateNumber(tx, requestedNumber));
  const date = original?.date ?? today();
  const common = {
    number,
    date: printDate(date),
    customerName: note.customer.nameAr,
  };
  const pdf = await renderNotePdf(
    lines
      ? { ...common, template: "ENGLISH_PICTURE", lines }
      : {
          ...common,
          template: "ARABIC_STANDARD",
          company: company.safeParse(
            (await tx.setting.findUnique({ where: { key: "company" } }))?.value,
          ).data,
          lines: note.lines.map((line) => ({
            ...line,
            productName: line.product.displayName,
          })),
        },
  );
  const stored = await savePdf(tx, note.id, pdf, pdfPath);
  const confirmed = await tx.issueNote.update({
    where: { id: note.id },
    data: {
      status: "CONFIRMED",
      date,
      number,
      pictureIncomplete,
      pdfPath: stored.pdfPath,
    },
    include: detail,
  });
  await saveConfirmationJob(tx, note.id, note.source);
  return { ...confirmed, pdf: { byteSize: stored.byteSize } };
}
export async function confirmNote(
  actor: Actor,
  key: string,
  expected?: string,
  requestedNumber?: number,
  telegram?: TelegramConfirmation,
) {
  authorize(actor, "note.confirm");
  return issueTransaction(async (tx, pdfPath) => {
    let before: Note;
    if (telegram) {
      const existing = await tx.issueNote.findUnique({
        where: { id: id.parse(key) },
        include: detail,
      });
      if (existing) {
        if (
          existing.source !== "TELEGRAM" ||
          existing.createdById !== actor.id ||
          !existing.number
        )
          throw new NoteConflict();
        await telegram.checkpoint(tx, existing.id);
        return existing;
      }
      before = await tx.issueNote.create({
        data: {
          id: key,
          ...(await fields(tx, telegram.fields, "ARABIC_STANDARD")),
          source: telegram.source,
          createdById: actor.id,
          date: today(),
        },
        include: detail,
      });
    } else before = await find(tx, actor, key, true);
    requireCurrentDraft(before, expected);
    const prior = before.supersedesId
      ? await find(tx, actor, before.supersedesId, true)
      : null;
    if (
      prior &&
      (prior.status !== "CONFIRMED" || requestedNumber !== undefined)
    )
      throw new NoteConflict();
    const note = await issue(
      tx,
      before,
      prior?.number,
      pdfPath,
      requestedNumber,
    );
    await audit(
      tx,
      actor.id,
      "confirm",
      "IssueNote",
      key,
      before,
      telegram
        ? { ...note, telegramUserId: String(telegram.telegramUserId) }
        : note,
    );
    if (telegram) await telegram.checkpoint(tx, note.id);
    return note;
  });
}

export async function recentIssuedNotes(actor: Actor) {
  authorize(actor, "note.read");
  return db.issueNote.findMany({
    where: {
      createdById: actor.id,
      status: "CONFIRMED",
      NOT: { successor: { is: { status: { not: "DRAFT" } } } },
    },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    take: 5,
    select: { id: true, number: true, customer: { select: { nameAr: true } } },
  });
}

export async function issuedNoteByNumber(actor: Actor, number: number) {
  authorize(actor, "note.read");
  return db.issueNote.findFirst({
    where: { number, status: { not: "DRAFT" }, ...scope(actor) },
    orderBy: { version: "desc" },
    select: {
      id: true,
      number: true,
      pdfPath: true,
      customer: { select: { nameAr: true } },
    },
  });
}

export async function issuedNoteById(actor: Actor, key: string) {
  authorize(actor, "note.read");
  const parsed = id.safeParse(key);
  if (!parsed.success) return null;
  return db.issueNote.findFirst({
    where: { id: parsed.data, status: { not: "DRAFT" }, ...scope(actor) },
    select: {
      id: true,
      number: true,
      pdfPath: true,
      customer: { select: { nameAr: true } },
    },
  });
}
export async function supersedeNote(
  actor: Actor,
  key: string,
  input: unknown,
  reason: string,
) {
  authorize(actor, "note.supersede");
  const why = reasonInput.parse(reason);
  return issueTransaction(async (tx, pdfPath) => {
    const before = await find(tx, actor, key, true);
    if (before.status !== "CONFIRMED" || !before.number || before.successor)
      throw new NoteConflict();
    const revision = await draft(tx, actor, input, before);
    const note = await issue(tx, revision, before.number, pdfPath);
    await audit(tx, actor.id, "supersede", "IssueNote", note.id, before, {
      ...note,
      reason: why,
    });
    return note;
  });
}
export class PicturesUnavailable extends Error {}

export async function retryNotePictures(actor: Actor, key: string) {
  authorize(actor, "picture.retry");
  return issueTransaction(async (tx, pdfPath) => {
    const before = await find(tx, actor, key, true);
    if (
      before.template !== "ENGLISH_PICTURE" ||
      before.status !== "CONFIRMED" ||
      !before.number ||
      before.successor ||
      !before.pictureIncomplete
    )
      throw new NoteConflict();
    // Copy issued lines directly. A set may have been renamed or relinked since issue.
    const revision = await tx.issueNote.create({
      data: {
        customerId: before.customerId,
        template: before.template,
        date: before.date,
        createdById: before.createdById,
        supersedesId: before.id,
        version: before.version + 1,
        lines: {
          create: before.lines.map(
            ({
              productId,
              position,
              sourceSetId,
              setGroupId,
              quantity,
              recipientName,
              remarks,
              redRemark,
            }) => ({
              productId,
              position,
              sourceSetId,
              setGroupId,
              quantity,
              recipientName,
              remarks,
              redRemark,
            }),
          ),
        },
      },
      include: detail,
    });
    const note = await issue(
      tx,
      revision,
      before.number,
      pdfPath,
      undefined,
      before,
    );
    await audit(tx, actor.id, "supersede", "IssueNote", note.id, before, {
      ...note,
      reason: "picture.retry",
    });
    return note;
  });
}
export async function voidNote(actor: Actor, key: string, reason: string) {
  authorize(actor, "note.void");
  const voidReason = reasonInput.parse(reason);
  return db.$transaction(async (tx) => {
    const before = await find(tx, actor, key, true);
    if (before.status !== "CONFIRMED" || before.successor)
      throw new NoteConflict();
    const note = await tx.issueNote.update({
      where: { id: key },
      data: { status: "VOIDED", voidReason },
      include: detail,
    });
    await audit(tx, actor.id, "void", "IssueNote", key, before, note);
    return note;
  });
}
export async function getNote(actor: Actor, key: string) {
  authorize(actor, "note.read");
  return db.$transaction(async (tx) => {
    const note = await find(tx, actor, key);
    await audit(tx, actor.id, "read", "IssueNote", key);
    return note;
  });
}
export const archivePageSize = 25;

export async function listNotes(actor: Actor, input: unknown = {}) {
  authorize(actor, "note.read");
  const f = filters.parse(input);
  const number = Number(
    f.q?.replace(/[٠-٩]/g, (c) => String(c.charCodeAt(0) - 1632)),
  );
  const issuedSuccessor = { is: { status: { not: "DRAFT" as const } } };
  const [date, key] = f.before?.split("|") ?? [];
  const before = date ? new Date(date) : undefined;
  return db.$transaction(async (tx) => {
    const rows = await tx.issueNote.findMany({
      where: {
        ...scope(actor),
        status:
          f.status === "SUPERSEDED"
            ? "CONFIRMED"
            : f.status === "ALL"
              ? undefined
              : f.status,
        ...(f.status === "SUPERSEDED"
          ? { successor: issuedSuccessor }
          : f.status === "CONFIRMED"
            ? { NOT: { successor: issuedSuccessor } }
            : {}),
        date: {
          gte: f.from ? new Date(f.from) : undefined,
          lte: f.to ? new Date(f.to) : undefined,
        },
        version: f.amended ? { gt: 1 } : undefined,
        template: f.template,
        customerId: f.customerId,
        lines: f.productId
          ? {
              some: {
                OR: [{ productId: f.productId }, { sourceSetId: f.productId }],
              },
            }
          : undefined,
        AND: before
          ? [
              {
                OR: [
                  { createdAt: { lt: before } },
                  { createdAt: before, id: { lt: key } },
                ],
              },
            ]
          : undefined,
        OR: f.q
          ? [
              { customer: { nameAr: { contains: f.q, mode: "insensitive" } } },
              {
                lines: {
                  some: {
                    OR: [
                      { remarks: { contains: f.q, mode: "insensitive" } },
                      {
                        printedMainName: { contains: f.q, mode: "insensitive" },
                      },
                      {
                        printedPieceName: {
                          contains: f.q,
                          mode: "insensitive",
                        },
                      },
                      {
                        product: {
                          OR: [
                            {
                              displayName: {
                                contains: f.q,
                                mode: "insensitive",
                              },
                            },
                            { aliases: { has: f.q } },
                          ],
                        },
                      },
                      {
                        sourceSet: {
                          displayName: { contains: f.q, mode: "insensitive" },
                        },
                      },
                    ],
                  },
                },
              },
              ...(Number.isInteger(number) && number > 0 && number <= 2147483647
                ? [{ number }]
                : []),
            ]
          : undefined,
      },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      take: archivePageSize + 1,
      select: {
        id: true,
        number: true,
        status: true,
        date: true,
        createdAt: true,
        template: true,
        source: true,
        version: true,
        pdfPath: true,
        customer: { select: { nameAr: true } },
        successor: { select: { status: true } },
        pdf: { select: { byteSize: true } },
      },
    });
    const counts = rows.length
      ? await tx.noteLine.groupBy({
          by: ["noteId"],
          where: { noteId: { in: rows.map((row) => row.id) } },
          _count: { _all: true },
        })
      : [];
    const countByNote = new Map(
      counts.map((row) => [row.noteId, row._count._all]),
    );
    await audit(tx, actor.id, "list", "IssueNote", "archive", undefined, f);
    return rows.map((row) => ({
      ...row,
      _count: { lines: countByNote.get(row.id) ?? 0 },
    }));
  });
}
export async function noteCatalog(actor: Actor, piecesOnly = false) {
  authorize(actor, "note.read");
  const [customers, products, setting] = await Promise.all([
    db.customer.findMany({
      orderBy: { nameAr: "asc" },
      select: { id: true, nameAr: true, active: true, defaultTemplate: true },
    }),
    db.product.findMany({
      where: {
        kind: piecesOnly ? "PIECE" : undefined,
      },
      orderBy: { displayName: "asc" },
      select: {
        id: true,
        displayName: true,
        images: { orderBy: { position: "asc" }, take: 1 },
        aliases: true,
        active: true,
        kind: true,
        components: componentSelect,
        defaultCustomerId: true,
        singleLineSet: true,
      },
    }),
    db.setting.findUnique({
      where: { key: "voiceThresholds" },
      select: { value: true },
    }),
  ]);
  return {
    picturesAvailable: !!imageStore(),
    limits: thresholds.parse(setting?.value ?? defaults),
    customers,
    products: products.map(({ images, ...p }) => ({
      ...p,
      nameAr: p.displayName,
      components: reviewComponents(p.components),
      thumbnail: images.length ? pictures(images)[0]?.url : undefined,
    })),
  };
}
export async function recentNotes(actor: Actor) {
  authorize(actor, "note.read");
  return db.$transaction(async (tx) => {
    const where = { createdById: actor.id };
    const rows = await tx.issueNote.findMany({
      where,
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      take: 10,
      include: {
        customer: true,
        successor: { select: { status: true } },
        _count: { select: { lines: true } },
        pdf: { select: { byteSize: true } },
      },
    });
    const customers = await tx.$queryRaw<
      { id: string; nameAr: string; defaultTemplate: NoteTemplate }[]
    >`
      SELECT c.id, c."nameAr", c."defaultTemplate" FROM "IssueNote" n JOIN "Customer" c ON c.id=n."customerId"
      WHERE n."createdById"=${actor.id} AND c.active GROUP BY c.id
      ORDER BY max(n."updatedAt") DESC, c.id LIMIT 4`;
    await audit(tx, actor.id, "recent", "IssueNote", "workspace");
    return { rows, customers };
  });
}
