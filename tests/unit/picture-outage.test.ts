import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import { afterAll, expect, it, vi } from "vitest";
import { closeChromium } from "@/pdf/chromium";
import { templates } from "@/pdf/templates";
import { db } from "@/server/db";
import { imageStore, warmPicture } from "@/server/images";
import { FakeImageStore } from "@/server/images/store";
import { log } from "@/server/log";
import {
  confirmNote,
  createDraft,
  retryNotePictures,
  PicturesUnavailable,
  NoteConflict,
} from "@/server/notes";
import { readPdf } from "@/server/pdf-storage";
import { Denied } from "@/server/permissions";

// Leave the shared counter to the consecutive numbering tests.
vi.mock("@/server/counter", async (original) => {
  let number = 820000;
  return {
    ...(await original<typeof import("@/server/counter")>()),
    allocateNumber: async () => ++number,
  };
});
afterAll(closeChromium, 60000);

it.each(["timeout", 404, 429] as const)(
  "keeps a locked PDF on %s and requires owner approval to replace it",
  async (outage) => {
    const keeper = await db.user.create({
      data: { name: "Keeper", username: randomUUID(), role: "KEEPER" },
    });
    const owner = await db.user.create({
      data: { name: "Owner", username: randomUUID(), role: "OWNER" },
    });
    const customer = await db.customer.create({
      data: { nameAr: "Picture outage", defaultTemplate: "ENGLISH_PICTURE" },
    });
    const key = randomUUID();
    const product = await db.product.create({
      data: {
        aliases: [key],
        displayName: "Outage chair",

        images: {
          create: {
            cloudinaryPublicId: key,
            version: 1,
            position: 1,
            width: 100,
            height: 70,
          },
        },
      },
    });
    const store = imageStore() as FakeImageStore;
    store.files.set(
      key,
      await readFile("tests/fixtures/en-picture/image7.png"),
    );
    const original = await createDraft(keeper, {
      customerId: customer.id,
      lines: [{ productId: product.id, quantity: 2, recipientName: "منى" }],
    });
    const warn = vi.spyOn(log, "warn");
    const render = vi.spyOn(templates.ENGLISH_PICTURE, "render");
    const missing = async () =>
      (
        await db.product.findMany({
          where: { images: { some: { downloadFailed: true } } },
        })
      ).map((p) => p.id);
    const start = store.downloads;
    try {
      store.outage = outage;
      const issued = await confirmNote(keeper, original.id);
      expect(issued).toMatchObject({
        status: "CONFIRMED",
        pictureIncomplete: true,
      });
      expect(store.downloads - start).toBe(3);
      expect(render.mock.calls[0][0].lines[0].pictures).toEqual([null]);
      expect(warn).toHaveBeenCalledWith(
        expect.objectContaining({ productId: product.id }),
        "Picture download failed",
      );
      expect(await missing()).toContain(product.id);
      const pdf = await readPdf(issued);
      expect(Buffer.from(pdf!).subarray(0, 4).toString()).toBe("%PDF");
      await expect(retryNotePictures(keeper, issued.id)).rejects.toBeInstanceOf(
        Denied,
      );
      await expect(retryNotePictures(owner, issued.id)).rejects.toBeInstanceOf(
        PicturesUnavailable,
      );
      expect(
        await db.issueNote.count({ where: { supersedesId: issued.id } }),
      ).toBe(0);
      store.outage = undefined;
      await db.product.update({
        where: { id: product.id },
        data: { displayName: "Changed" },
      });
      await warmPicture(key);
      const warmed = store.downloads;
      const revision = await retryNotePictures(owner, issued.id);
      expect(store.downloads).toBe(warmed);
      expect(revision).toMatchObject({
        number: issued.number,
        date: issued.date,
        version: 2,
        createdById: keeper.id,
        supersedesId: issued.id,
        pictureIncomplete: false,
      });
      expect(render.mock.calls[1][0].lines[0]).toMatchObject({
        productNameEn: "Outage chair",
        quantity: 2,
        recipientName: "منى",
        pictures: [expect.stringMatching(/^data:image/)],
      });
      expect(await missing()).not.toContain(product.id);
      expect(await readPdf(issued)).toEqual(pdf);
      expect(await readPdf(revision)).not.toEqual(pdf);
      await expect(retryNotePictures(owner, issued.id)).rejects.toBeInstanceOf(
        NoteConflict,
      );
      expect(
        await db.auditLog.count({
          where: {
            entityId: revision.id,
            userId: owner.id,
            action: "supersede",
          },
        }),
      ).toBe(1);
    } finally {
      store.outage = undefined;
      store.files.delete(key);
      warn.mockRestore();
      render.mockRestore();
    }
  },
  60000,
);
