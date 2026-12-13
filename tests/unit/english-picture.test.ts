import { readFile } from "node:fs/promises";
import { PNG } from "pngjs";
import { afterAll, expect, it } from "vitest";
import { getDocument, OPS } from "pdfjs-dist/legacy/build/pdf.mjs";
import { closeChromium } from "@/pdf/chromium";
import { renderEnglishPicturePdf, renderNotePdf } from "@/pdf/render-note-pdf";
import { englishPictureSchema } from "@/pdf/templates/english-picture";
import { compareRaster, hasPoppler } from "../../scripts/pdf-comparison";
import { numbers, sampleEnglish } from "../fixtures/en-picture/samples";

afterAll(closeChromium, 60000);

// A local move of a small label can pass the page-wide pixel count.
// Compare the four ink edges inside each field, excluding rules and watermark.
// One raster pixel covers quantization at the edge of a glyph or photograph.
type Region = [left: number, top: number, right: number, bottom: number];
function inkBounds(image: PNG, [left, top, right, bottom]: Region) {
  let x0 = right,
    y0 = bottom,
    x1 = left,
    y1 = top;
  for (let y = top; y < bottom; y++)
    for (let x = left; x < right; x++) {
      if (image.data[4 * (y * image.width + x)] >= 160) continue;
      x0 = Math.min(x0, x);
      y0 = Math.min(y0, y);
      x1 = Math.max(x1, x);
      y1 = Math.max(y1, y);
    }
  return [x0, y0, x1, y1];
}

async function checkPositions(number: number) {
  const dir = "tests/output/en-picture/" + number + "/";
  const [reference, actual] = await Promise.all(
    ["expected", "actual"].map(async (name) =>
      PNG.sync.read(await readFile(dir + name + ".png")),
    ),
  );
  const fields: Region[] = [
    [500, 15, 742, 115],
    [220, 120, 1010, 211],
    [75, 230, 420, 295],
    [460, 230, 690, 295],
    [825, 230, 1150, 295],
    [140, 1400, 1100, 1460],
    [75, 1480, 325, 1545],
    [350, 1480, 745, 1545],
    [790, 1480, 1000, 1545],
    [50, 1590, 1040, 1710],
    [1050, 1600, 1200, 1740],
  ];
  const columns = [75, 150, number === 1004 ? 450 : 515, 975, 1162];
  const rows =
    number === 1004
      ? [357, 423, 559, 695, 831, 967, 1103, 1239, 1375]
      : [357, 423, 561, 697, 833, 969, 1105, 1241, 1377];
  for (let row = 0; row < 8; row++)
    for (let col = 0; col < 4; col++) {
      const top = rows[row] + 1,
        bottom = rows[row + 1] - 2;
      if (number === 1015 && row === 1 && col === 2) {
        fields.push([517, top, 844, bottom], [844, top, 973, bottom]);
      } else fields.push([columns[col] + 2, top, columns[col + 1] - 2, bottom]);
    }
  for (const region of fields) {
    const expected = inkBounds(reference, region);
    const rendered = inkBounds(actual, region);
    const delta = rendered.map((edge, i) => Math.abs(edge - expected[i]));
    expect(
      Math.max(...delta),
      "Ink bounds at " + region.join(","),
    ).toBeLessThanOrEqual(1);
  }
}

it.skipIf(!hasPoppler()).each(numbers)(
  "matches Word note %i at 150 DPI",
  async (number) => {
    const data = await sampleEnglish(number);
    const pdf = await renderNotePdf({ ...data, template: "ENGLISH_PICTURE" });
    expect(await compareRaster("en-picture/" + number, pdf)).toBeLessThan(0.3);
    await checkPositions(number);
  },
  60000,
);

it("accepts only valid dates and up to three local raster images", () => {
  const line = { productNameEn: "Chair", quantity: 1, pictures: [null] };
  const data = {
    customerName: "Store",
    number: 1,
    date: "01/12/2026",
    lines: [line],
  };
  expect(englishPictureSchema.safeParse(data).success).toBe(true);
  expect(
    englishPictureSchema.safeParse({ ...data, date: "31/02/2026" }).success,
  ).toBe(false);
  for (const pictures of [
    [null, null, null, null],
    ["https://example.com/image.png"],
    ["data:image/svg+xml;base64,AAAA"],
  ])
    expect(
      englishPictureSchema.safeParse({
        ...data,
        lines: [{ ...line, pictures }],
      }).success,
    ).toBe(false);
});

it.each([8, 14])(
  "paginates %i lines without splitting rows or repeating the signature block",
  async (count) => {
    const sample = await sampleEnglish(1004);
    const three = sample.lines.slice(0, 3).map((line) => line.pictures![0]);
    const lines = Array.from({ length: count }, (_, i) => ({
      productNameEn:
        "Product" +
        String(i + 1).padStart(2, "0") +
        (i === 6 ? " extended".repeat(22) + " Tail" : ""),
      recipientName: i === 1 ? "منى 123 ٤٥٦" : undefined,
      quantity: 1,
      pictures: i === 1 ? three : i === 0 ? null : [],
    }));
    const bytes = await renderEnglishPicturePdf({ ...sample, lines });
    const task = getDocument({ data: new Uint8Array(bytes) });
    try {
      const pdf = await task.promise;
      expect(pdf.numPages).toBe(2);
      for (const pageNo of [1, 2]) {
        const page = await pdf.getPage(pageNo);
        const items = (await page.getTextContent()).items;
        const text = items
          .map((t) => ("str" in t ? t.str : ""))
          .join("")
          .normalize("NFKC")
          .replace(/\s/g, "");
        expect(text).toContain("WAREHOUSEISSUENOTE");
        expect(text).toContain("No.ItemPictureQuantity");
        expect(text).toContain("CARPITURE");
        expect(text).toContain("italianfurniture-eg.com");
        expect(text.match(/Product\d\d/g)).toEqual(
          lines
            .slice((pageNo - 1) * 7, pageNo * 7)
            .map((l) => l.productNameEn.split(" ")[0]),
        );
        const serials = items.flatMap((t) =>
          "str" in t && t.transform[4] < 65 && /^0[1-7]$/.test(t.str)
            ? [t.str]
            : [],
        );
        expect(serials).toEqual(["01", "02", "03", "04", "05", "06", "07"]);
        for (const phrase of [
          "Iacknowledgereceipt",
          "ApprovedBy:",
          "WarehouseKeeper:",
          "Driver:",
        ])
          expect(text.includes(phrase)).toBe(pageNo === 2);
        const ops = await page.getOperatorList();
        // Logo, watermark and QR on each sheet. Only row 2 has product photos.
        expect(
          ops.fnArray.filter((op) => op === OPS.paintImageXObject),
        ).toHaveLength(pageNo === 1 ? 6 : 3);
        if (pageNo === 1) {
          expect(text).toContain("Tail");
          expect(text).toMatch(/منى|ىنم/);
          expect(text).toContain("123");
          expect(text).toContain("٤٥٦");
        }
      }
    } finally {
      await task.destroy();
    }
  },
  60000,
);
