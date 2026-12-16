import { afterAll, expect, it, vi } from "vitest";
import { chromium } from "playwright";
import { PDFDocument } from "pdf-lib";
import { chromiumHealthy, closeChromium } from "@/pdf/chromium";
import { renderEnglishPicturePdf } from "@/pdf/render-note-pdf";
import { sampleEnglish } from "../fixtures/en-picture/samples";

afterAll(closeChromium, 60000);

it("renders twenty pictured notes on one browser with two slots and releases every context", async () => {
  const sample = await sampleEnglish(1004);
  const launch = vi.spyOn(chromium, "launch");
  try {
    await chromiumHealthy();
    const browser: import("playwright").Browser =
      await launch.mock.results[0].value;
    const open = browser.newContext.bind(browser);
    let peak = 0;
    const contexts = vi
      .spyOn(browser, "newContext")
      .mockImplementation(async (options) => {
        const context = await open(options);
        peak = Math.max(peak, browser.contexts().length);
        return context;
      });
    const batch = async (count: number) =>
      Promise.all(
        Array.from({ length: count }, async (_, i) => {
          const pdf = await renderEnglishPicturePdf({
            ...sample,
            number: 9100 + i,
          });
          expect((await PDFDocument.load(pdf)).getPageCount()).toBe(1);
          expect(pdf.byteLength).toBeLessThan(1500000);
        }),
      );
    await batch(2);
    await batch(20);
    expect(contexts).toHaveBeenCalledTimes(22);
    expect(launch).toHaveBeenCalledTimes(1);
    expect(peak).toBe(2);
    expect(browser.contexts()).toHaveLength(0);
    expect(await chromiumHealthy()).toBe(true);
  } finally {
    launch.mockRestore();
  }
}, 120000);
