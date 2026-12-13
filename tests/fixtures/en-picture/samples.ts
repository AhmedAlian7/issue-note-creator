import { readFile, rm } from "node:fs/promises";
import sharp from "sharp";
import { FakeImageStore } from "../../../src/server/images/store";
import type { EnglishPictureData } from "../../../src/pdf/templates/english-picture";

export const numbers = [1004, 1015] as const;
const products = [
  "New Berlin – Right Arm Module",
  "New Berlin – Center Armless Module 90cm",
  "New Berlin – Center Armless Module 180cm",
  "New Berlin – Corner Wedge Module",
  "New Berlin – Chaise Module",
  "New Berlin Chair",
  "New Berlin – Ottoman",
  "Queen Corner – Right",
];
// Word stores the six bitmaps in EMR_STRETCHDIBITS records (bottom-up BGRX).
function bitmap(bytes: Buffer) {
  const record = bytes.readUInt32LE(4);
  if (bytes.readUInt32LE(record) !== 81) throw Error("Unexpected EMF record");
  const header = record + bytes.readUInt32LE(record + 48);
  const width = bytes.readInt32LE(header + 4),
    height = bytes.readInt32LE(header + 8);
  const data = bytes.subarray(record + bytes.readUInt32LE(record + 56));
  for (let i = 0; i < data.length; i += 4) {
    const red = data[i + 2];
    data[i + 2] = data[i];
    data[i] = red;
    data[i + 3] = 255;
  }
  return sharp(data, { raw: { width, height, channels: 4 } }).flip();
}

// Reproduce the Word drawing extents and source crops using the original
// bitmap dimensions. The renderer gets only the resulting raster data URIs.
const media = [
  ["image1.emf", 103.21, 60.95],
  ["image2.emf", 73.14, 62.91],
  ["image3.emf", 97.17, 60.94],
  ["image4.emf", 76.19, 63.79],
  ["image5.emf", 92.36, 61.8],
  ["image6.emf", 56.45, 63.56],
  ["image7.png", 72.35, 58.63],
  ["image1.jpeg", 135.26, 47.05],
  ["image2.jpeg", 37.6, 41.97],
] as const;

export async function sampleEnglish(
  number: (typeof numbers)[number],
): Promise<EnglishPictureData> {
  const store = new FakeImageStore();
  try {
    const photos = await Promise.all(
      media.map(async ([file, w, h]) => {
        const input = await readFile("tests/fixtures/en-picture/" + file);
        const image = file.endsWith(".emf") ? bitmap(input) : sharp(input);
        if (file === "image1.jpeg")
          image.extract({ left: 0, top: 55, width: 431, height: 150 });
        if (file === "image2.jpeg")
          image.extract({ left: 8, top: 23, width: 117, height: 131 });
        // Preserve Word's physical drawing dimensions in the JPEG print density.
        // The right-arm EMF draws only 277 of its 280 logical pixels.
        if (file === "image1.emf")
          image.extend({ right: 3, background: "white" });
        const { data, info } = await image
          .jpeg({ quality: 75 })
          .toBuffer({ resolveWithObject: true });
        const jfif = Buffer.from("ffe000104a46494600010101000000000000", "hex");
        const horizontal = Math.round(
          (info.width * 72) / (file === "image1.emf" ? 104.4 : w),
        );
        const squarePixels = file.endsWith(".emf") && file !== "image1.emf";
        jfif.writeUInt16BE(horizontal, 12);
        jfif.writeUInt16BE(
          squarePixels ? horizontal : Math.round((info.height * 72) / h),
          14,
        );
        store.files.set(
          file,
          Buffer.concat([data.subarray(0, 2), jfif, data.subarray(2)]),
        );
        const bytes = await store.fetchForPdf({
          cloudinaryPublicId: file,
          version: 1,
          hasAlpha: false,
        });
        return "data:image/jpeg;base64," + bytes.toString("base64");
      }),
    );
    const first = "عبدالرحمن حمدي محمد",
      second = "وسام سيد العربي";
    function line(i: number, recipientName?: string) {
      return {
        productNameEn: products[i],
        quantity: 1,
        recipientName,
        pictures: i === 7 ? photos.slice(7) : [photos[i]],
      };
    }
    return {
      number,
      date: "13/12/2026",
      customerName: "CARPITURE",
      lines:
        number === 1004
          ? products.slice(0, 7).map((_, i) => line(i))
          : [
              line(7),
              line(0, first),
              line(1, first),
              line(4, first),
              line(0, second),
              line(4, second),
              line(5, second),
            ],
    };
  } finally {
    await rm(store.dir, { recursive: true, force: true });
  }
}
