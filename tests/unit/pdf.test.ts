import { expect, it, vi } from "vitest";
import { PDFDocument } from "pdf-lib";
import { rendererName, renderNotePdf } from "../../src/pdf/render-note-pdf";
import { noteTemplate } from "../../src/pdf/note-template";
import { sample } from "../../scripts/pdf-sample-data";
import { compareNote, hasPoppler } from "../../scripts/pdf-comparison";

// The pixel comparison needs Poppler. CI installs it; a bare Windows machine
// still verifies page geometry with the structural test below.
const poppler = hasPoppler();

it("omits the phone by default and prints it when configured", () => {
  expect(noteTemplate(sample, false)).toContain(
    'italianfurniture-eg.com</tspan><tspan x="154.70">| Cairo, Egypt',
  );

  const company = { website: "example.com", phone: " ", city: "Cairo, Egypt" };
  expect(noteTemplate({ ...sample, company }, false)).toContain(
    "example.com | Cairo, Egypt",
  );
  expect(
    noteTemplate({ ...sample, company: { ...company, phone: "12345" } }, false),
  ).toContain("example.com | 12345 | Cairo, Egypt");
});

it("uses Cloudflare on Netlify even if Playwright is configured", () => {
  vi.stubEnv("PDF_RENDERER", "playwright");
  vi.stubEnv("SITE_ID", "test-site-id");
  vi.stubEnv("SITE_NAME", "test-site");
  try {
    expect(rendererName()).toBe("cloudflare");
    vi.stubEnv("SITE_ID", undefined);
    expect(rendererName()).toBe("playwright");
  } finally {
    vi.unstubAllEnvs();
  }
});

it.skipIf(!poppler).each(["Template", "Sample-972"] as const)(
  "matches the Word export for %s",
  async (name) => {
    expect(await compareNote(name)).toBeLessThan(0.2);
  },
  60000,
);
it("continues a note across pages", async () => {
  const lines = Array.from({ length: 21 }, () => sample.lines[0]);
  const pdf = await PDFDocument.load(await renderNotePdf({ ...sample, lines }));
  expect(pdf.getPageCount()).toBe(3);
}, 60000);

it("renders twenty notes submitted concurrently", async () => {
  const results = await Promise.all(
    Array.from({ length: 20 }, (_, index) =>
      renderNotePdf({ ...sample, number: 1000 + index }),
    ),
  );
  for (const buffer of results) {
    expect((await PDFDocument.load(buffer)).getPageCount()).toBe(1);
  }
}, 120_000);
