import { randomUUID } from "node:crypto";
import type { ProductImage } from "@/generated/prisma/client";
import { ar } from "@/lib/i18n";
import { confirmation, signing, ordering, type Picture } from "@/lib/images";
import { db, type Prisma } from "../db";
import { Denied, authorize, type Actor } from "../permissions";
import { audit } from "../audit";
import { log } from "../log";
import { folder, imageStore, PictureError, type ImageStore } from "./store";
import { pdfSize, cleanupImageCache } from "./cache";
export { imageStore, PictureError, type ImageStore } from "./store";
const t = ar.images;
type Tx = Prisma.TransactionClient;
export function requireStore() {
  const store = imageStore();
  if (!store) throw new PictureError(t.disabled, 503);
  return store;
}
export function pictures(
  images: ProductImage[],
  store = imageStore(),
): Picture[] {
  return images.map(({ id, cloudinaryPublicId, version, width, height }) => ({
    id,
    url: store?.deliveryUrl(cloudinaryPublicId, version, "thumb") ?? "",
    width,
    height,
  }));
}
async function locked(tx: Tx, productId: string) {
  await tx.$queryRaw`SELECT id FROM "Product" WHERE id=${productId} FOR UPDATE`;
  const product = await tx.product.findFirst({
    where: { id: productId, kind: "PIECE" },
    select: { images: { orderBy: { position: "asc" } } },
  });
  if (!product) throw new PictureError(t.conflict, 404);
  return product.images;
}
function checkSlot(rows: ProductImage[], replaceId?: string | null) {
  const old = rows.find((p) => p.id === replaceId);
  if (replaceId && !old) throw new PictureError(t.conflict, 409);
  if (!old && rows.length >= 3) throw new PictureError(t.full, 409);
  return old;
}
export async function authorizeInitialUpload(
  tx: Tx,
  actor: Actor,
  productId: string,
  replaceId?: string | null,
) {
  if (actor.role !== "KEEPER") return authorize(actor, "product.manage");
  if (
    replaceId ||
    !(await tx.product.findFirst({
      where: {
        id: productId,
        kind: "PIECE",
        active: true,
        needsReview: true,
        registeredById: actor.id,
        registeredAt: { gte: new Date(Date.now() - 15 * 60 * 1000) },
      },
      select: { id: true },
    }))
  )
    throw new Denied();
}
export async function signUpload(
  actor: Actor,
  productId: string,
  input: unknown,
  store = requireStore(),
) {
  const data = signing.parse(input);
  return db.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtext(${"images:" + actor.id}))::text`;
    if (
      (await tx.imageUpload.count({
        where: {
          actorId: actor.id,
          createdAt: { gt: new Date(Date.now() - 60000) },
        },
      })) >= 60
    )
      throw new PictureError(t.limit, 429);
    await authorizeInitialUpload(tx, actor, productId, data.replaceId);
    checkSlot(await locked(tx, productId), data.replaceId);
    const ticket = await tx.imageUpload.create({
      data: {
        ...data,
        actorId: actor.id,
        productId,
        publicId: folder() + "/" + productId + "/" + randomUUID(),
      },
    });
    return store.signUpload(ticket);
  });
}
const ticketScope = (actor: Actor, productId: string) => ({
  productId,
  actorId: actor.id,
  consumed: false,
  createdAt: { gte: new Date(Date.now() - 3600000) },
});
export async function fakeUpload(
  actor: Actor,
  productId: string,
  id: string,
  bytes: Buffer,
) {
  await authorizeInitialUpload(db, actor, productId);
  const store = requireStore();
  if (!("upload" in store) || typeof store.upload !== "function")
    throw new PictureError(t.invalid, 404);
  const ticket = await db.imageUpload.findFirst({
    where: { ...ticketScope(actor, productId), id },
  });
  if (!ticket) throw new PictureError(t.conflict, 409);
  return store.upload(ticket, bytes);
}
async function discard(store: ImageStore, publicId: string) {
  await store.destroy(publicId);
  await db.imageUpload.deleteMany({ where: { publicId, consumed: false } });
}
export async function confirmUpload(
  actor: Actor,
  productId: string,
  input: unknown,
  store = requireStore(),
) {
  await authorizeInitialUpload(db, actor, productId);
  const { publicId, version } = confirmation.parse(input);
  const where = { ...ticketScope(actor, productId), publicId };
  const ticket = await db.imageUpload.findFirst({ where });
  if (!ticket) throw new PictureError(t.conflict, 409);
  const info = await store.inspect(ticket, version).catch(async (error) => {
    if (error instanceof PictureError && error.status === 400) {
      const result = await db.imageUpload.updateMany({
        where,
        data: { consumed: true },
      });
      if (result.count) await store.destroy(publicId);
    }
    throw error;
  });
  const { rows, old } = await db.$transaction(async (tx) => {
    const current = await locked(tx, productId);
    await authorizeInitialUpload(tx, actor, productId, ticket.replaceId);
    if (
      !(await tx.imageUpload.updateMany({ where, data: { consumed: true } }))
        .count
    )
      throw new PictureError(t.conflict, 409);
    const old = checkSlot(current, ticket.replaceId);
    if (old) await tx.productImage.delete({ where: { id: old.id } });
    const row = await tx.productImage.create({
      data: {
        ...info,
        productId,
        cloudinaryPublicId: publicId,
        version,
        position: old?.position ?? current.length + 1,
      },
    });
    await audit(
      tx,
      actor.id,
      old ? "image.replace" : "image.upload",
      "Product",
      productId,
      old,
      row,
    );
    return {
      rows: await tx.productImage.findMany({
        where: { productId },
        orderBy: { position: "asc" },
      }),
      old,
    };
  });
  if (old) await discard(store, old.cloudinaryPublicId);
  return pictures(rows, store);
}
export async function editPictures(
  actor: Actor,
  productId: string,
  action: { remove: string } | { ids: string[] },
  store = requireStore(),
) {
  authorize(actor, "product.manage");
  const { rows, removed } = await db.$transaction(async (tx) => {
    const current = await locked(tx, productId);
    const removed =
      "remove" in action
        ? current.find((row) => row.id === action.remove)
        : undefined;
    if ("remove" in action && !removed) throw new PictureError(t.conflict, 409);
    const ids =
      "ids" in action
        ? ordering.parse(action).ids
        : current.filter((row) => row !== removed).map((row) => row.id);
    if (
      ids.length !== current.length - Number(!!removed) ||
      new Set(ids).size !== ids.length
    )
      throw new PictureError(t.conflict, 409);
    const rows = ids.map((id, index) => {
      const row = current.find((item) => item.id === id);
      if (!row) throw new PictureError(t.conflict, 409);
      return { ...row, position: index + 1 };
    });
    // Positions are unique and bounded. Reinsert the same IDs within this transaction to swap slots.
    await tx.productImage.deleteMany({ where: { productId } });
    if (rows.length) await tx.productImage.createMany({ data: rows });
    await audit(
      tx,
      actor.id,
      removed ? "image.delete" : "image.reorder",
      "Product",
      productId,
      current,
      rows,
    );
    return { rows, removed };
  });
  if (removed) await discard(store, removed.cloudinaryPublicId);
  return pictures(rows, store);
}
export async function cleanupImages(store = requireStore()) {
  const expired = await db.imageUpload.findMany({
    where: { createdAt: { lt: new Date(Date.now() - 7200000) } },
  });
  for (const ticket of expired) {
    if (
      await db.productImage.findUnique({
        where: { cloudinaryPublicId: ticket.publicId },
      })
    )
      continue;
    await store.destroy(ticket.publicId);
    await db.imageUpload.delete({ where: { id: ticket.id } });
  }
  await cleanupImageCache();
}
export async function productPicturesForPdf(
  products: { id: string; images: ProductImage[] }[],
  store: ImageStore | null = imageStore(),
  client: Pick<Tx, "setting" | "productImage"> = db,
) {
  const size = await pdfSize(client);
  const failed: string[] = [],
    recovered: string[] = [];
  const results = await Promise.all(
    products.map(async (product) => {
      const pictures = await Promise.all(
        [...product.images]
          .sort((a, b) => a.position - b.position)
          .map(async (image) => {
            try {
              if (!store) throw new Error("No picture store");
              const bytes = await store.fetchForPdf(image, size);
              if (image.downloadFailed) recovered.push(image.id);
              return bytes;
            } catch {
              log.warn(
                { productId: product.id, imageId: image.id },
                "Picture download failed",
              );
              if (!image.downloadFailed) failed.push(image.id);
              return null;
            }
          }),
      );
      return {
        productId: product.id,
        pictures,
        missing: !pictures.length,
        failed: pictures.some((data) => !data),
      };
    }),
  );
  // Replacements have new IDs, so stale results cannot flag a new upload.
  for (const [ids, downloadFailed] of [
    [failed, true],
    [recovered, false],
  ] as const) {
    if (ids.length)
      await client.productImage.updateMany({
        where: { id: { in: ids } },
        data: { downloadFailed },
      });
  }
  return results;
}
export async function warmPicture(publicId: string) {
  try {
    const image = await db.productImage.findUnique({
      where: { cloudinaryPublicId: publicId },
    });
    if (image)
      await productPicturesForPdf([{ id: image.productId, images: [image] }]);
  } catch {
    log.warn("Picture cache warm-up failed");
  }
}
export const withoutPictures = {
  kind: "PIECE",
  active: true,
  images: { none: {} },
} satisfies Prisma.ProductWhereInput;
export async function missingProducts(actor: Actor) {
  authorize(actor, "product.manage");
  const rows = await db.product.findMany({
    where: withoutPictures,
    orderBy: { displayName: "asc" },
    select: {
      id: true,
      displayName: true,
      usedInSets: {
        where: { set: { active: true } },
        select: { set: { select: { displayName: true } } },
      },
    },
  });
  return rows.map(({ usedInSets, ...p }) => ({
    ...p,
    displayName: usedInSets.length
      ? usedInSets
          .map(({ set }) => set.displayName + " – " + p.displayName)
          .join(" / ")
      : p.displayName,
  }));
}
