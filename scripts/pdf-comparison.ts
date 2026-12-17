import { execFileSync } from "node:child_process";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { PNG } from "pngjs";
import { PDFDocument } from "pdf-lib";
import pixelmatch from "pixelmatch";
import { renderNotePdf } from "../src/pdf/render-note-pdf";
import { sample } from "./pdf-sample-data";
const dpi = "150";

export function hasPoppler() {
  try {
    execFileSync("pdftoppm", ["-v"], { stdio: "ignore" });
    return true;
  } catch {
    return false;
  }
}

export async function samePdfContent(actual: Buffer, expected: Buffer) {
  const [a, b] = await Promise.all([
    PDFDocument.load(actual),
    PDFDocument.load(expected),
  ]);
  if (a.getPageCount() !== b.getPageCount()) return false;
  for (let i = 1; i <= a.getPageCount(); i++) {
    const raster = (input: Buffer) =>
      execFileSync(
        "pdftoppm",
        [
          "-r",
          dpi,
          "-f",
          String(i),
          "-l",
          String(i),
          "-png",
          "-singlefile",
          "-",
        ],
        { input, maxBuffer: 16 * 1024 * 1024 },
      );
    const left = PNG.sync.read(raster(actual));
    const right = PNG.sync.read(raster(expected));
    if (
      left.width !== right.width ||
      left.height !== right.height ||
      !left.data.equals(right.data)
    )
      return false;
  }
  return true;
}
export async function compareNote(
  name: "Template" | "Sample-972",
  previews = false,
) {
  return compareRaster(
    name,
    await renderNotePdf(name === "Template" ? null : sample),
    previews,
    // The Word exports still print the old contact text after the website.
    // This rectangle is measured in pixels at the comparison DPI.
    { x: 320, y: 1706, width: 324, height: 25 },
  );
}

export async function compareRaster(
  name: string,
  pdf: Buffer,
  previews = false,
  ignored?: { x: number; y: number; width: number; height: number },
) {
  const dir = "tests/output/" + name;
  await mkdir(dir, { recursive: true });
  await writeFile(dir + "/actual.pdf", pdf);
  execFileSync("pdftoppm", [
    "-r",
    dpi,
    "-png",
    "-singlefile",
    dir + "/actual.pdf",
    dir + "/actual",
  ]);
  const expectedBytes = await readFile("tests/fixtures/" + name + ".png");
  await writeFile(dir + "/expected.png", expectedBytes);
  const expected = PNG.sync.read(expectedBytes),
    actual = PNG.sync.read(await readFile(dir + "/actual.png"));
  const { width, height } = expected;
  if (width !== actual.width || height !== actual.height)
    throw Error(
      "Raster dimensions differ for " +
        name +
        ": " +
        actual.width +
        " × " +
        actual.height,
    );
  const diff = new PNG({ width, height });
  const compared = ignored ? new PNG({ width, height }) : actual;
  if (ignored) {
    actual.data.copy(compared.data);
    const { x, y, width, height } = ignored;
    PNG.bitblt(expected, compared, x, y, width, height, x, y);
  }
  const pixels = pixelmatch(
    expected.data,
    compared.data,
    diff.data,
    width,
    height,
    { includeAA: false, threshold: 0.1 },
  );
  await writeFile(dir + "/diff.png", PNG.sync.write(diff));
  if (previews) {
    const side = new PNG({ width: width * 2, height }),
      overlay = new PNG({ width, height });
    PNG.bitblt(expected, side, 0, 0, width, height, 0, 0);
    PNG.bitblt(actual, side, 0, 0, width, height, width, 0);
    for (let i = 0; i < overlay.data.length; i++)
      overlay.data[i] = Math.round((expected.data[i] + actual.data[i]) / 2);
    await writeFile(dir + "/side-by-side.png", PNG.sync.write(side));
    await writeFile(dir + "/overlay.png", PNG.sync.write(overlay));
  }
  const percentage = (100 * pixels) / (width * height);
  console.log(
    name + ": " + percentage.toFixed(5) + "% (" + pixels + " pixels)",
  );
  return percentage;
}
