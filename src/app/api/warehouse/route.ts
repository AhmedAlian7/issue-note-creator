import { after } from "next/server";
import { sendConfirmation } from "@/server/reports/confirmation";
import { boundedJson, apiRoute } from "@/server/http";
import { z } from "zod";
import { currentUser } from "@/server/session";
import { allowed, Denied } from "@/server/permissions";
import { catalogCommand, changeCatalog, MissingPin } from "@/server/catalog";
import {
  previewPictureNote,
  retryNotePictures,
  PicturesUnavailable,
  updateDraft,
  confirmNote,
  voidNote,
  supersedeNote,
  duplicateNote,
  createDraft,
  NoteConflict,
} from "@/server/notes";
import {
  customNoteNumber,
  draftTimestamp,
  draftUpdate,
  id,
  noteInput,
  reasonInput,
} from "@/lib/inputs";
import {
  nextNoteNumber,
  NoteNumberTaken,
  NoteNumberTooLow,
} from "@/server/counter";
import { Prisma } from "@/generated/prisma/client";
import { ar } from "@/lib/i18n";
import { hasPdf } from "@/server/pdf-storage";
import { ProductSetConflict } from "@/server/product-sets";

import {
  suggestPrintName,
  createPictureProduct,
  spokenName,
  printName,
} from "@/server/picture-product";
import { allowVoiceRequest } from "@/server/voice";
import { saveSetting, settingInput } from "@/server/settings";
const command = z.discriminatedUnion("action", [
  z.strictObject({ action: z.literal("setting"), setting: settingInput }),
  z.strictObject({ action: z.literal("catalog"), command: catalogCommand }),
  z.strictObject({ action: z.literal("create"), fields: noteInput }),
  z.strictObject({ action: z.literal("nextNumber") }),
  z.strictObject({ action: z.literal("previewPicture"), fields: noteInput }),
  z.strictObject({
    action: z.literal("suggestPrintName"),
    spokenText: spokenName,
  }),
  z.strictObject({
    action: z.literal("pictureProduct"),
    spokenText: spokenName,
    nameEn: printName,
  }),
  z.strictObject({
    action: z.literal("edit"),
    id,
    fields: draftUpdate,
    expected: draftTimestamp,
  }),
  z.strictObject({
    action: z.literal("confirm"),
    id,
    expected: draftTimestamp,
    number: customNoteNumber.optional(),
  }),
  z.strictObject({ action: z.literal("duplicate"), id }),
  z.strictObject({
    action: z.literal("retryPictures"),
    id,
    approved: z.literal(true),
  }),
  z.strictObject({ action: z.literal("void"), id, reason: reasonInput }),
  z.strictObject({
    action: z.literal("supersede"),
    id,
    fields: noteInput,
    reason: reasonInput,
  }),
]);
export const POST = apiRoute("warehouse", async (request: Request) => {
  const actor = await currentUser();
  if (!actor) return Response.json({ error: ar.login }, { status: 401 });
  if (!allowed(actor.role, "workspace"))
    return Response.json({ error: ar.denied }, { status: 403 });
  const parsed = command.safeParse(await boundedJson(request, 512 * 1024));
  if (!parsed.success)
    return Response.json({ error: ar.invalid }, { status: 400 });
  const c = parsed.data;
  try {
    if (c.action === "previewPicture") {
      const pdf = await previewPictureNote(actor, c.fields);
      return new Response(new Uint8Array(pdf), {
        headers: {
          "Content-Type": "application/pdf",
          "Cache-Control": "private, no-store",
        },
      });
    }
    if (c.action === "pictureProduct")
      return Response.json({
        id: await createPictureProduct(actor, c.spokenText, c.nameEn),
      });
    if (c.action === "suggestPrintName") {
      if (!allowVoiceRequest(actor.id))
        return Response.json({ error: ar.voice.limited }, { status: 429 });
      return Response.json(await suggestPrintName(actor, c.spokenText));
    }
    if (c.action === "nextNumber")
      return Response.json({ nextNumber: await nextNoteNumber() });
    if (c.action === "setting") {
      await saveSetting(actor, c.setting);
      return new Response(null, { status: 204 });
    }
    if (c.action === "catalog")
      return Response.json({ id: await changeCatalog(actor, c.command) });
    const note = await (async () => {
      switch (c.action) {
        case "create":
          return createDraft(actor, c.fields);
        case "duplicate":
          return duplicateNote(actor, c.id);
        case "retryPictures":
          return retryNotePictures(actor, c.id);
        case "edit":
          return updateDraft(actor, c.id, c.fields, c.expected);
        case "confirm":
          return confirmNote(actor, c.id, c.expected, c.number);
        case "supersede":
          return supersedeNote(actor, c.id, c.fields, c.reason);
        case "void":
          return voidNote(actor, c.id, c.reason);
      }
    })();
    if (
      c.action === "confirm" ||
      c.action === "supersede" ||
      c.action === "retryPictures"
    )
      after(() => sendConfirmation(note.id));
    const { pdfPath, pdf, ...result } = note;
    return Response.json(
      { ...result, hasPdf: hasPdf({ pdfPath, pdf }) },
      {
        status: ["duplicate", "create", "supersede", "retryPictures"].includes(
          c.action,
        )
          ? 201
          : 200,
      },
    );
  } catch (err) {
    if (err instanceof PicturesUnavailable)
      return Response.json(
        { error: ar.pictureNote.unavailable },
        { status: 409 },
      );
    if (err instanceof MissingPin)
      return Response.json({ error: ar.errors.provisionPin }, { status: 400 });
    if (err instanceof Denied)
      return Response.json({ error: ar.denied }, { status: 403 });
    if (err instanceof ProductSetConflict)
      return Response.json({ error: ar.productSet.conflict }, { status: 409 });
    if (err instanceof NoteNumberTaken)
      return Response.json({ error: ar.notes.numberTaken }, { status: 409 });
    if (err instanceof NoteNumberTooLow)
      return Response.json(
        {
          error: ar.notes.numberAboveCounter(err.nextNumber),
          nextNumber: err.nextNumber,
        },
        { status: 409 },
      );
    if (
      err instanceof NoteConflict ||
      (err instanceof Prisma.PrismaClientKnownRequestError &&
        ["P2002", "P2003", "P2025"].includes(err.code))
    )
      return Response.json({ error: ar.conflict }, { status: 409 });
    throw err;
  }
});
