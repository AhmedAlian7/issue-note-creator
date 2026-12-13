import { mkdir, writeFile } from "node:fs/promises";
import { closeChromium } from "../src/pdf/chromium";
import { renderEnglishPicturePdf } from "../src/pdf/templates/english-picture";
import { numbers, sampleEnglish } from "../tests/fixtures/en-picture/samples";
import { compareRaster } from "./pdf-comparison";

try {
  await mkdir("out", { recursive: true });
  for (const n of numbers) {
    const pdf = await renderEnglishPicturePdf(await sampleEnglish(n));
    const file = "out/en-sample-" + n + ".pdf";
    await writeFile(file, pdf);
    console.log(file);
    if (process.argv[2] === "diff")
      await compareRaster("en-picture/" + n, pdf, true);
  }
} finally {
  await closeChromium();
}
