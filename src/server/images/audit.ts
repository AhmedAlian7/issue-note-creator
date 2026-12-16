import { v2 as cloudinary } from "cloudinary";
import { z } from "zod";
import { db } from "../db";
import { folder } from "./store";

const page = z.object({
  resources: z.array(z.object({ public_id: z.string().min(1) })),
  next_cursor: z.string().min(1).nullish(),
});

type Row = { id: string; productId: string; cloudinaryPublicId: string };
export async function auditImages(
  rows: Row[],
  prefix: string,
  list: (cursor?: string) => Promise<unknown>,
  lookup: (ids: string[]) => Promise<unknown>,
) {
  const used = new Set(rows.map((row) => row.cloudinaryPublicId));
  const found = new Set<string>();
  const cursors = new Set<string>();
  let cursor: string | undefined;
  do {
    const result = page.parse(await list(cursor));
    for (const asset of result.resources) {
      if (!asset.public_id.startsWith(prefix))
        throw new Error("Unexpected image prefix");
      found.add(asset.public_id);
    }
    cursor = result.next_cursor ?? undefined;
    if (cursor && cursors.has(cursor))
      throw new Error("Repeated inventory cursor");
    if (cursor) cursors.add(cursor);
  } while (cursor);
  // A folder change must not make older, valid uploads appear missing.
  const outside = [...used].filter((id) => !id.startsWith(prefix));
  for (let i = 0; i < outside.length; i += 20) {
    const ids = outside.slice(i, i + 20);
    const result = page.parse(await lookup(ids));
    if (result.next_cursor) throw new Error("Incomplete image lookup");
    for (const asset of result.resources)
      if (used.has(asset.public_id)) found.add(asset.public_id);
  }
  return {
    missing: rows.filter((row) => !found.has(row.cloudinaryPublicId)),
    unused: [...found].filter((id) => !used.has(id)).sort(),
  };
}

export async function cloudinaryAudit() {
  const {
    CLOUDINARY_CLOUD_NAME: cloud_name,
    CLOUDINARY_API_KEY: api_key,
    CLOUDINARY_API_SECRET: api_secret,
  } = process.env;
  if (
    !cloud_name ||
    !/^[-\w]+$/.test(cloud_name) ||
    !api_key ||
    !api_secret ||
    process.env.IMAGE_STORE === "fake"
  )
    throw new Error("Cloudinary unavailable");
  const options = {
    cloud_name,
    api_key,
    api_secret,
    resource_type: "image" as const,
    type: "upload",
    timeout: 15000,
  };
  const prefix = folder() + "/";
  const rows = await db.productImage.findMany({
    select: { id: true, productId: true, cloudinaryPublicId: true },
    orderBy: { cloudinaryPublicId: "asc" },
  });
  return auditImages(
    rows,
    prefix,
    (next_cursor) =>
      cloudinary.api.resources({
        ...options,
        prefix,
        next_cursor,
        max_results: 500,
      }),
    (ids) => cloudinary.api.resources_by_ids(ids, options),
  );
}
