import { expect, it } from "vitest";
import { readFile, readdir, rm } from "node:fs/promises";
import { randomUUID } from "node:crypto";
import { db } from "@/server/db";
import { Denied } from "@/server/permissions";
import {
  delivery,
  FakeImageStore,
  CloudinaryStore,
  PictureError,
} from "@/server/images/store";
import { v2 as cloudinary } from "cloudinary";
import {
  signUpload,
  confirmUpload,
  editPictures,
  missingProducts,
  productPicturesForPdf,
} from "@/server/images";
import { cached, cleanCache, defaultSize } from "@/server/images/cache";
import { parseProducts, importProducts } from "@/server/images/import";
import { matchFile, maxBytes } from "@/lib/images";

async function setup() {
  const actor = await db.user.create({
    data: { username: randomUUID(), name: "Pictures", role: "ADMIN" },
  });
  const product = await db.product.create({
    data: {
      displayName: randomUUID(),
    },
  });
  const store = new FakeImageStore();
  const bytes = await readFile("src/pdf/assets/logo.png");
  const input = { bytes: bytes.length, mime: "image/png" };
  async function upload(replaceId?: string) {
    const signed = await signUpload(
      actor,
      product.id,
      { ...input, replaceId },
      store,
    );
    const ticket = await db.imageUpload.findUniqueOrThrow({
      where: { publicId: signed.publicId },
    });
    const response = await store.upload(ticket, bytes);
    return { publicId: response.public_id, version: response.version };
  }
  return { actor, product, store, bytes, input, upload };
}
it("permits initial photos only on the keeper's own recent registration", async () => {
  const { actor, product, store, input, bytes } = await setup();
  const keeper = { ...actor, role: "KEEPER" as const };
  await db.product.update({
    where: { id: product.id },
    data: { registeredById: keeper.id, needsReview: true },
  });
  const sign = () => signUpload(keeper, product.id, input, store);
  const signed = await sign();
  const ticket = await db.imageUpload.findUniqueOrThrow({
    where: { publicId: signed.publicId },
  });
  const image = await store.upload(ticket, bytes);
  const rows = await confirmUpload(
    keeper,
    product.id,
    { publicId: image.public_id, version: image.version },
    store,
  );
  expect(rows).toHaveLength(1);
  await expect(
    signUpload(keeper, product.id, { ...input, replaceId: rows[0].id }, store),
  ).rejects.toBeInstanceOf(Denied);
  await db.product.update({
    where: { id: product.id },
    data: { registeredAt: new Date(0) },
  });
  await expect(sign()).rejects.toBeInstanceOf(Denied);
});
it("limits signatures by role, product, file type, bytes and rate, and sniffs the original", async () => {
  const { actor, product, store, bytes, input } = await setup();
  const sign = (data: unknown) => signUpload(actor, product.id, data, store);
  await expect(
    signUpload({ ...actor, role: "KEEPER" }, product.id, input, store),
  ).rejects.toBeInstanceOf(Denied);
  for (const bad of [
    { ...input, bytes: maxBytes + 1 },
    { ...input, mime: "image/gif" },
    { ...input, folder: "other" },
  ])
    await expect(sign(bad)).rejects.toThrow();
  const signed = await sign(input);
  expect(signed.maxBytes).toBe(10485760);
  expect(signed.fields.folder).toMatch(new RegExp("/" + product.id + "$"));
  expect(signed.fields.allowed_formats).toBe("png,jpg,webp");
  expect(signed.fields.overwrite).toBe("false");
  const ticket = await db.imageUpload.findUniqueOrThrow({
    where: { publicId: signed.publicId },
  });
  const config = {
    cloud_name: "fixture",
    api_key: "fixture",
    api_secret: randomUUID(),
  };
  const { signature, api_key, ...params } = new CloudinaryStore(
    config,
  ).signUpload(ticket).fields;
  expect(api_key).toBe(config.api_key);
  expect(signature).toBe(
    cloudinary.utils.api_sign_request(params, config.api_secret),
  );
  expect(signature).not.toBe(
    cloudinary.utils.api_sign_request(
      { ...params, folder: "other/product" },
      config.api_secret,
    ),
  );
  await expect(
    store.upload({ ...ticket, mime: "image/jpeg" }, bytes),
  ).rejects.toBeInstanceOf(PictureError);
  const truncated = bytes.subarray(0, Math.floor(bytes.length / 2));
  await expect(
    store.upload({ ...ticket, bytes: truncated.length }, truncated),
  ).rejects.toBeInstanceOf(PictureError);
  await expect(
    store.upload(ticket, Buffer.alloc(bytes.length)),
  ).rejects.toBeInstanceOf(PictureError);
  await db.imageUpload.createMany({
    data: Array.from({ length: 59 }, () => ({
      actorId: actor.id,
      productId: product.id,
      publicId: randomUUID(),
      ...input,
    })),
  });
  await expect(sign(input)).rejects.toMatchObject({ status: 429 });
});
it("serializes competing confirmations and audits reorder, replacement and deletion", async () => {
  const { actor, product, store, upload } = await setup();
  const confirm = (data: unknown) =>
    confirmUpload(actor, product.id, data, store);
  const tickets = await Promise.all(Array.from({ length: 4 }, () => upload()));
  await expect(
    confirmUpload(actor, randomUUID(), tickets[0], store),
  ).rejects.toMatchObject({ status: 409 });
  const results = await Promise.allSettled(tickets.map(confirm));
  expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(3);
  await expect(upload()).rejects.toMatchObject({ status: 409 });
  const rows = await db.productImage.findMany({
    where: { productId: product.id },
    orderBy: { position: "asc" },
  });
  expect(rows.map((p) => p.position)).toEqual([1, 2, 3]);
  expect((await missingProducts(actor)).some((p) => p.id === product.id)).toBe(
    false,
  );
  await expect(
    confirm({ publicId: rows[0].cloudinaryPublicId, version: 1 }),
  ).rejects.toMatchObject({ status: 409 });
  const ids = rows.map((p) => p.id).reverse();
  await expect(
    editPictures(actor, product.id, { ids: [ids[0], ids[0], ids[2]] }, store),
  ).rejects.toThrow();
  expect(
    (await editPictures(actor, product.id, { ids }, store)).map((p) => p.id),
  ).toEqual(ids);
  const next = await confirm(await upload(ids[1]));
  expect(next[1].id).not.toBe(ids[1]);
  expect(store.files.has(rows[1].cloudinaryPublicId)).toBe(false);
  for (const item of next)
    await editPictures(actor, product.id, { remove: item.id }, store);
  expect(
    await db.productImage.count({ where: { productId: product.id } }),
  ).toBe(0);
  expect(
    await db.productImage.count({ where: { productId: product.id } }),
  ).toBe(0);
  const audit = await db.auditLog.findMany({ where: { userId: actor.id } });
  expect(audit.map((row) => row.action)).toEqual(
    expect.arrayContaining([
      "image.upload",
      "image.reorder",
      "image.replace",
      "image.delete",
    ]),
  );
}, 30000);
it("uses versioned transformations, caches a single download, cleans stale versions and marks failures", async () => {
  const { actor, product, store, upload, bytes } = await setup();
  try {
    const ticket = await upload();
    await confirmUpload(actor, product.id, ticket, store);
    const image = await db.productImage.findFirstOrThrow({
      where: { productId: product.id },
    });
    const id = image.cloudinaryPublicId;
    expect(store.deliveryUrl(id, 1, "thumb")).toMatch(
      /^data:image\/png;base64,/,
    );
    expect(delivery("fixture", id, 8, "thumb")).toContain(
      "c_fit,w_200,h_140,f_auto,q_auto/v8/",
    );
    expect(store.deliveryUrl(id, 8, "original")).toContain("/upload/v8/" + id);
    expect(
      store.deliveryUrl(id, 8, "pdf", true, { width: 100, height: 60 }),
    ).toContain("c_fit,w_200,h_120,f_png,q_auto:good/v8/");
    expect(store.deliveryUrl(id, 9, "pdf")).toContain("f_jpg,q_auto:good/v9/");
    const [a, b] = await Promise.all([
      store.fetchForPdf(image),
      store.fetchForPdf(image),
    ]);
    expect(a.equals(bytes) && b.equals(bytes)).toBe(true);
    await store.fetchForPdf(image);
    expect(store.downloads).toBe(1);
    await store.fetchForPdf({ ...image, version: 2 });
    expect(store.downloads).toBe(2);
    await cleanCache([image], defaultSize, store.dir);
    expect(await readdir(store.dir)).toHaveLength(1);
    store.failures = 3;
    const result = await productPicturesForPdf(
      [
        { id: "empty", images: [] },
        { id: "mixed", images: [image, { ...image, version: 2 }] },
      ],
      store,
    );
    expect(store.downloads).toBe(5);
    expect(result[0].missing).toBe(true);
    expect(result[1].failed).toBe(true);
    expect(result[1].pictures[1]).toBeNull();
  } finally {
    await rm(store.dir, { recursive: true, force: true });
  }
});
it("caps parallel PDF downloads at four", async () => {
  const store = new FakeImageStore();
  let active = 0,
    peak = 0;
  try {
    await Promise.all(
      Array.from({ length: 12 }, (_, i) =>
        cached(
          { cloudinaryPublicId: String(i), version: 1, hasAlpha: false },
          defaultSize,
          async () => {
            peak = Math.max(peak, ++active);
            await new Promise((r) => setTimeout(r, 20));
            active--;
            return Buffer.from("picture");
          },
          store.dir,
        ),
      ),
    );
    expect(peak).toBe(4);
  } finally {
    await rm(store.dir, { recursive: true, force: true });
  }
});
it("distinguishes ambiguous, normalized, mapped and unmatched names", () => {
  const products = [
    {
      id: "1",
      displayName: "Berlin – Seat",
      pictureFileName: "ABC.webp",
      count: 0,
    },
    { id: "2", displayName: "Berlin_Seat", pictureFileName: null, count: 0 },
  ];
  expect(matchFile("berlin-seat.JPG", products)).toHaveLength(2);
  expect(matchFile("a b_c.PNG", products)).toEqual([products[0]]);
  expect(matchFile("other.jpg", products)).toEqual([]);
});
it("previews CSV safely and preserves aliases and unrelated products when updating", async () => {
  const { actor, product } = await setup();
  const csv =
    '\ufeffEnglish print name,Arabic spoken names,Picture file name\r\n"Seat, large",كرسي|فوتيه,seat.jpg';
  expect(parseProducts(csv)[0].aliases).toEqual(["كرسي", "فوتيه"]);
  expect(() => parseProducts("Chair,a\nCHAIR,b")).toThrow();
  const preview = await importProducts(actor, csv);
  expect(preview.rows[0].action).toBe("create");
  expect(
    await db.product.count({ where: { displayName: "Seat, large" } }),
  ).toBe(0);
  await importProducts(actor, csv, preview.hash);
  await expect(importProducts(actor, csv, preview.hash)).rejects.toMatchObject({
    status: 409,
  });
  const update = ' "Seat, large",مقعد'.trim();
  const second = await importProducts(actor, update);
  expect(second.rows[0].action).toBe("update");
  await importProducts(actor, update, second.hash);
  expect(
    await db.product.findFirst({ where: { displayName: "Seat, large" } }),
  ).toMatchObject({
    aliases: ["كرسي", "فوتيه", "مقعد"],
    pictureFileName: "seat.jpg",
  });
  expect(
    await db.product.findUnique({ where: { id: product.id } }),
  ).not.toBeNull();
});
