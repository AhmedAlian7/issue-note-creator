import { createHash, randomUUID } from "node:crypto";
import {
  mkdir,
  readFile,
  readdir,
  rename,
  rm,
  writeFile,
} from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { setTimeout as wait } from "node:timers/promises";
import { log } from "../log";
import { db } from "../db";
import { imageSize, type Size } from "@/lib/images";

export type Asset = {
  cloudinaryPublicId: string;
  version: number;
  hasAlpha: boolean;
};
export const defaultSize = { width: 322, height: 87 };
export async function pdfSize(client: Pick<typeof db, "setting"> = db) {
  const row = await client.setting.findUnique({
    where: { key: "englishPictureSize" },
  });
  return imageSize.safeParse(row?.value).data ?? defaultSize;
}
const root = () =>
  process.env.IMAGE_CACHE_DIR || join(tmpdir(), "italian-note-pictures");
function key(asset: Asset, size: Size) {
  return (
    createHash("sha256")
      .update(
        JSON.stringify([
          asset.cloudinaryPublicId,
          asset.version,
          "pdf",
          size.width,
          size.height,
          asset.hasAlpha,
        ]),
      )
      .digest("hex") + ".img"
  );
}
const pending = new Map<string, Promise<Buffer>>();
const queue: (() => void)[] = [];
let active = 0;
async function limited<T>(work: () => Promise<T>) {
  if (active >= 4) await new Promise<void>((resolve) => queue.push(resolve));
  else active++;
  try {
    return await work();
  } finally {
    const next = queue.shift();
    if (next) next();
    else active--;
  }
}
export function cached(
  asset: Asset,
  size: Size,
  download: (timeout: number) => Promise<Buffer>,
  dir = root(),
) {
  const path = join(dir, key(asset, size));
  const current = pending.get(path);
  if (current) return current;
  // Include queue time so an outage cannot exhaust the issue transaction.
  const deadline = Date.now() + 12000;
  const work = limited(async () => {
    try {
      const data = await readFile(path);
      if (data.length) return data;
    } catch {}
    let bytes: Buffer | undefined;
    for (let attempt = 0; attempt < 3; attempt++) {
      try {
        const remaining = deadline - Date.now();
        if (remaining <= 0) throw new Error("Picture deadline exceeded");
        bytes = await download(Math.min(3500, remaining));
        if (!bytes.length) throw new Error("Empty picture");
        break;
      } catch {
        if (attempt === 2 || Date.now() >= deadline) {
          throw new Error("Picture unavailable");
        }
        await wait(100 * 2 ** attempt);
      }
    }
    if (!bytes?.length) throw new Error("Empty picture");
    const temp = path + "." + randomUUID();
    try {
      await mkdir(dir, { recursive: true });
      await writeFile(temp, bytes);
      await rename(temp, path);
    } catch {
      await rm(temp, { force: true }).catch(() => {});
      log.warn("Picture cache unavailable");
    }
    return bytes;
  }).finally(() => pending.delete(path));
  pending.set(path, work);
  return work;
}
export async function cleanCache(assets: Asset[], size: Size, dir = root()) {
  const keep = new Set(assets.map((asset) => key(asset, size)));
  for (const name of await readdir(dir).catch(() => []))
    if (/^[a-f0-9]{64}\.img$/.test(name) && !keep.has(name))
      await rm(join(dir, name), { force: true });
}
export async function cleanupImageCache() {
  await cleanCache(await db.productImage.findMany(), await pdfSize());
}
