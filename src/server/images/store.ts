import { v2 as cloudinary } from "cloudinary";
import sharp from "sharp";
import { z } from "zod";
import { randomUUID } from "node:crypto";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { ar } from "@/lib/i18n";
import { maxBytes, type Size, type Upload } from "@/lib/images";
import { cached, defaultSize, pdfSize, type Asset } from "./cache";
import { log } from "../log";
import type { ImageUpload } from "@/generated/prisma/client";
const t = ar.images;
export class PictureError extends Error {
  constructor(
    message: string,
    readonly status = 400,
  ) {
    super(message);
  }
}
type Preset = "thumb" | "pdf" | "original";
type Info = { width: number; height: number; hasAlpha: boolean };
export interface ImageStore {
  signUpload(ticket: ImageUpload): Upload;
  inspect(ticket: ImageUpload, version: number): Promise<Info>;
  destroy(publicId: string): Promise<void>;
  deliveryUrl(
    publicId: string,
    version: number,
    preset: Preset,
    alpha?: boolean,
    size?: Size,
  ): string;
  fetchForPdf(image: Asset, size?: Size): Promise<Buffer>;
}
export function folder() {
  const value = process.env.CLOUDINARY_FOLDER || "italian-notes/products";
  if (value.length > 120 || !/^[-\w]+(\/[-\w]+)*$/.test(value))
    throw new PictureError(t.disabled, 503);
  return value;
}
function parameters(ticket: ImageUpload) {
  const index = ticket.publicId.lastIndexOf("/");
  return {
    folder: ticket.publicId.slice(0, index),
    public_id: ticket.publicId.slice(index + 1),
    timestamp: String(Math.floor(ticket.createdAt.getTime() / 1000)),
    context: "expected_bytes=" + ticket.bytes + "|max_bytes=" + maxBytes,
    allowed_formats: "png,jpg,webp",
    overwrite: "false",
  };
}
async function inspectBytes(data: Buffer, ticket: ImageUpload) {
  if (data.length !== ticket.bytes || data.length > maxBytes)
    throw new PictureError(t.invalid);
  try {
    const image = sharp(data, { limitInputPixels: 50000000, failOn: "error" });
    const meta = await image.metadata();
    if (
      !["jpeg", "png", "webp"].includes(meta.format) ||
      ticket.mime !== "image/" + meta.format
    )
      throw Error();
    // Metadata alone can accept a truncated file. Decode the pixels before saving it.
    const stats = await image.stats();
    const hasAlpha = meta.hasAlpha && !stats.isOpaque;
    return { width: meta.width, height: meta.height, hasAlpha };
  } catch {
    throw new PictureError(t.invalid);
  }
}
async function download(url: string, timeout = 15000) {
  const response = await fetch(url, {
    cache: "no-store",
    signal: AbortSignal.timeout(timeout),
    redirect: "error",
  });
  if (!response.ok || !response.body) throw Error();
  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.length;
    if (total > maxBytes) {
      await reader.cancel();
      throw new PictureError(t.invalid);
    }
    chunks.push(value);
  }
  return Buffer.concat(chunks);
}
export function delivery(
  cloud: string,
  publicId: string,
  version: number,
  preset: Preset,
  alpha = false,
  size = defaultSize,
) {
  const transformation =
    preset === "thumb"
      ? "c_fit,w_200,h_140,f_auto,q_auto/"
      : preset === "pdf"
        ? "c_fit,w_" +
          size.width * 2 +
          ",h_" +
          size.height * 2 +
          ",f_" +
          (alpha ? "png" : "jpg") +
          ",q_auto:good/"
        : "";
  return (
    "https://res.cloudinary.com/" +
    cloud +
    "/image/upload/" +
    transformation +
    "v" +
    version +
    "/" +
    publicId.split("/").map(encodeURIComponent).join("/")
  );
}
const resource = z.object({
  public_id: z.string(),
  version: z.int(),
  format: z.enum(["png", "jpg", "webp"]),
  bytes: z.int(),
  width: z.int().positive(),
  height: z.int().positive(),
});
type Config = { cloud_name: string; api_key: string; api_secret: string };
async function remote<T>(work: () => Promise<T>) {
  try {
    return await work();
  } catch (error) {
    if (error instanceof PictureError) throw error;
    log.warn("Cloudinary request failed");
    throw new PictureError(t.failure, 502);
  }
}
export class CloudinaryStore implements ImageStore {
  constructor(private config: Config) {}
  signUpload(ticket: ImageUpload) {
    const params = parameters(ticket);
    return {
      url:
        "https://api.cloudinary.com/v1_1/" +
        this.config.cloud_name +
        "/image/upload",
      publicId: ticket.publicId,
      maxBytes,
      fake: false,
      fields: {
        ...params,
        api_key: this.config.api_key,
        signature: cloudinary.utils.api_sign_request(
          params,
          this.config.api_secret,
        ),
      },
    };
  }
  deliveryUrl(
    id: string,
    version: number,
    preset: Preset,
    alpha = false,
    size = defaultSize,
  ) {
    return delivery(this.config.cloud_name, id, version, preset, alpha, size);
  }
  async inspect(ticket: ImageUpload, version: number) {
    return remote(async () => {
      const parsed = resource.safeParse(
        await cloudinary.api.resource(ticket.publicId, {
          ...this.config,
          resource_type: "image",
          timeout: 15000,
        }),
      );
      if (!parsed.success) throw new PictureError(t.invalid);
      const info = parsed.data;
      if (
        info.public_id !== ticket.publicId ||
        info.version !== version ||
        info.bytes !== ticket.bytes ||
        info.bytes > maxBytes
      )
        throw new PictureError(t.invalid);
      const original = await download(
        this.deliveryUrl(ticket.publicId, version, "original"),
      );
      const { hasAlpha } = await inspectBytes(original, ticket);
      return { width: info.width, height: info.height, hasAlpha };
    });
  }
  async destroy(publicId: string) {
    await remote(async () => {
      const options = { ...this.config, invalidate: true, timeout: 15000 };
      const result = await cloudinary.uploader.destroy(publicId, options);
      if (!["ok", "not found"].includes(result.result)) throw Error();
    });
  }
  async fetchForPdf(image: Asset, size?: Size) {
    const box = size ?? (await pdfSize());
    return cached(image, box, async (timeout) => {
      const bytes = await download(
        this.deliveryUrl(
          image.cloudinaryPublicId,
          image.version,
          "pdf",
          image.hasAlpha,
          box,
        ),
        timeout,
      );
      const meta = await sharp(bytes).metadata();
      if (!["png", "jpeg"].includes(meta.format)) throw Error();
      return bytes;
    });
  }
}
export class FakeImageStore implements ImageStore {
  outage?: "timeout" | 404 | 429;
  files = new Map<string, Buffer>();
  downloads = 0;
  failures = 0;
  constructor(readonly dir = join(tmpdir(), "fake-images-" + randomUUID())) {}
  signUpload(ticket: ImageUpload) {
    return {
      url: "/api/products/" + ticket.productId + "/images",
      fields: { ...parameters(ticket), ticket: ticket.id },
      publicId: ticket.publicId,
      maxBytes,
      fake: true,
    };
  }
  async upload(ticket: ImageUpload, bytes: Buffer) {
    if (this.files.has(ticket.publicId))
      throw new PictureError(t.conflict, 409);
    const info = await inspectBytes(bytes, ticket);
    this.files.set(ticket.publicId, bytes);
    return { ...info, public_id: ticket.publicId, version: 1 };
  }
  async inspect(ticket: ImageUpload, version: number) {
    const bytes = this.files.get(ticket.publicId);
    if (!bytes || version !== 1) throw new PictureError(t.invalid);
    return inspectBytes(bytes, ticket);
  }
  async destroy(id: string) {
    this.files.delete(id);
  }
  deliveryUrl(
    id: string,
    version: number,
    preset: Preset,
    alpha = false,
    size = defaultSize,
  ) {
    const bytes = this.files.get(id);
    if (!bytes && preset === "thumb") return "";
    if (bytes && preset === "thumb")
      return (
        "data:image/" +
        (bytes[0] === 137 ? "png" : bytes[0] === 255 ? "jpeg" : "webp") +
        ";base64," +
        bytes.toString("base64")
      );
    return delivery("fixture", id, version, preset, alpha, size);
  }
  async fetchForPdf(asset: Asset, size = defaultSize) {
    return cached(
      asset,
      size,
      async () => {
        this.downloads++;
        if (this.outage === "timeout")
          throw new DOMException("Timed out", "TimeoutError");
        if (this.outage) throw new Error("HTTP " + this.outage);
        const data = this.files.get(asset.cloudinaryPublicId);
        if (this.failures > 0) {
          this.failures--;
          throw Error();
        }
        if (!data) throw Error();
        return data;
      },
      this.dir,
    );
  }
}
const state = globalThis as typeof globalThis & { fakeImages?: FakeImageStore };
export function imageStore(): ImageStore | null {
  if (process.env.IMAGE_STORE === "fake" || process.env.NODE_ENV === "test")
    return (state.fakeImages ??= new FakeImageStore());
  const {
    CLOUDINARY_CLOUD_NAME: cloud_name,
    CLOUDINARY_API_KEY: api_key,
    CLOUDINARY_API_SECRET: api_secret,
  } = process.env;
  if (!cloud_name || !api_key || !api_secret || !/^[-\w]+$/.test(cloud_name))
    return null;
  return new CloudinaryStore({ cloud_name, api_key, api_secret });
}
