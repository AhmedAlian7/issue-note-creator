import { ar } from "@/lib/i18n";
import { maxBytes, signing, type Picture, type Upload } from "@/lib/images";

export type SelectedPicture = Picture & { file?: File };

// Keep the original whenever it already fits the upload and decoder limits.
export async function preparePicture(file: File) {
  const url = URL.createObjectURL(file);
  try {
    const bytes = new Uint8Array(await file.slice(0, 12).arrayBuffer());
    const header = String.fromCharCode(...bytes);
    const type = header.startsWith("\xff\xd8\xff")
      ? "image/jpeg"
      : header.startsWith("\x89PNG\r\n\x1a\n")
        ? "image/png"
        : header.startsWith("RIFF") && header.slice(8) === "WEBP"
          ? "image/webp"
          : null;
    if (!type) throw Error();
    const source = new Image();
    source.src = url;
    await source.decode();
    const { naturalWidth: width, naturalHeight: height } = source;
    if (!width || !height) throw Error();
    if (file.size <= maxBytes && width * height <= 50_000_000) {
      return {
        file: file.type === type ? file : new File([file], file.name, { type }),
        width,
        height,
      };
    }
    const canvas = document.createElement("canvas");
    const ctx = canvas.getContext("2d");
    if (!ctx) throw Error();
    // PNG keeps alpha even on browsers without WebP encoding support.
    const output = type === "image/jpeg" ? type : "image/png";
    let scale = Math.min(1, 3200 / Math.max(width, height));
    for (let attempt = 0; attempt < 6; attempt++, scale *= 0.75) {
      canvas.width = Math.max(1, Math.round(width * scale));
      canvas.height = Math.max(1, Math.round(height * scale));
      ctx.imageSmoothingQuality = "high";
      ctx.drawImage(source, 0, 0, canvas.width, canvas.height);
      const blob = await new Promise<Blob | null>((resolve) =>
        canvas.toBlob(resolve, output, 0.92),
      );
      if (blob?.size && blob.size <= maxBytes) {
        return {
          file: new File(
            [blob],
            output === "image/png" ? "picture.png" : "picture.jpg",
            { type: output },
          ),
          width: canvas.width,
          height: canvas.height,
        };
      }
    }
    throw Error();
  } catch {
    throw Error(ar.images.invalid);
  } finally {
    URL.revokeObjectURL(url);
  }
}
export async function send<T>(
  url: string,
  data: unknown,
  method = "POST",
): Promise<T> {
  const response = await fetch(url, {
    method,
    headers: { "content-type": "application/json" },
    body: JSON.stringify(data),
  }).catch(() => null);
  const body = await response?.json().catch(() => null);
  if (!response?.ok || !body) throw Error(body?.error || ar.images.failure);
  return body;
}
function direct(file: File, upload: Upload, progress: (value: number) => void) {
  return new Promise<{ public_id: string; version: number }>(
    (resolve, reject) => {
      const xhr = new XMLHttpRequest();
      xhr.open(upload.fake ? "PUT" : "POST", upload.url);
      xhr.timeout = 120000;
      xhr.responseType = "json";
      const fail = () => reject(Error(ar.images.failure));
      xhr.onerror = xhr.onabort = xhr.ontimeout = fail;
      xhr.upload.onprogress = (e) => {
        if (e.lengthComputable) progress(Math.round((95 * e.loaded) / e.total));
      };
      xhr.onload = () =>
        xhr.status >= 200 &&
        xhr.status < 300 &&
        xhr.response?.public_id === upload.publicId
          ? resolve(xhr.response)
          : fail();
      if (upload.fake) {
        xhr.setRequestHeader("x-image-ticket", upload.fields.ticket);
        xhr.send(file);
      } else {
        const form = new FormData();
        for (const [key, value] of Object.entries(upload.fields))
          form.append(key, value);
        form.append("file", file);
        xhr.send(form);
      }
    },
  );
}
export async function uploadFile(
  productId: string,
  source: File,
  progress: (percent: number) => void,
) {
  return uploadPrepared(
    productId,
    (await preparePicture(source)).file,
    progress,
  );
}
export async function uploadPrepared(
  productId: string,
  file: File,
  progress: (percent: number) => void,
  replaceId?: string,
) {
  const input = signing.safeParse({
    bytes: file.size,
    mime: file.type,
    replaceId,
  });
  if (!input.success) throw Error(ar.images.invalid);
  const url = "/api/products/" + productId + "/images";
  const signed = await send<Upload>(url + "/sign", input.data).catch(
    async (error) => {
      if (error.message !== ar.images.limit) throw error;
      await new Promise((resolve) => setTimeout(resolve, 61000));
      return send<Upload>(url + "/sign", input.data);
    },
  );
  const asset = await direct(file, signed, progress);
  const rows = await send<Picture[]>(url, {
    publicId: asset.public_id,
    version: asset.version,
  });
  progress(100);
  return rows;
}
