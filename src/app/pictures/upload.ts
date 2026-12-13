import { ar } from "@/lib/i18n";
import { signing, type Picture, type Upload } from "@/lib/images";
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
