import { readFile } from "node:fs/promises";
import { afterAll, expect, it } from "vitest";
import pixelmatch from "pixelmatch";
import { PNG } from "pngjs";
import { closeChromium } from "@/pdf/chromium";
import { formatPreview } from "@/server/telegram/preview";
import { renderPreviewPng } from "@/server/telegram/preview-image";
import { fixtures } from "../fixtures/telegram/cases";

const note = fixtures[0].expected;
const now = Date.parse("2026-11-29T22:30:00Z");
afterAll(closeChromium, 60_000);

it("snapshots the default RTL table with notes and the Cairo date", () => {
  expect(formatPreview(note, { now })).toMatchSnapshot();
});

it("snapshots the numbered RTL list with exactly one line per item", () => {
  const formatted = formatPreview(note, { now, mode: "numbered" });
  expect(formatted).not.toContain("|");
  expect(formatted.split("\n")).toHaveLength(note.lines.length + 4);
  expect(formatted).toMatchSnapshot();
});

it("matches the PDF-template preview PNG with the issue number left blank", async () => {
  const expected = PNG.sync.read(
    await readFile("tests/fixtures/telegram/preview.png"),
  );
  const actual = PNG.sync.read(Buffer.from(await renderPreviewPng(note, now)));
  expect([actual.width, actual.height]).toEqual([
    expected.width,
    expected.height,
  ]);
  const pixels = pixelmatch(
    expected.data,
    actual.data,
    null,
    actual.width,
    actual.height,
    { threshold: 0.1 },
  );
  expect(pixels / (actual.width * actual.height)).toBeLessThan(0.01);
}, 30_000);

it("lays out long drafts on multiple sheets within the photo dimensions", async () => {
  const lines = Array.from({ length: 100 }, () => note.lines[0]);
  const bytes = await renderPreviewPng({ ...note, lines }, now);
  const png = PNG.sync.read(Buffer.from(bytes));
  expect(png.width).toBeGreaterThan(1500);
  expect(png.height).toBeGreaterThan(5500);
  expect(png.width + png.height).toBeLessThanOrEqual(10_000);
  expect(bytes.length).toBeLessThan(10_000_000);
}, 30_000);
