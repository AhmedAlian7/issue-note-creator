> Shared catalog update, December 2026. Both designs use the same products, sets, aliases and optional piece pictures. Use displayName for printing. Switching designs preserves selected lines. Earlier catalog separation and rematching instructions are superseded.

# English picture issue note

## Sources and units

The Word PDF exports in `references/en-picture` are the visual authority. The paired Word files are `WAREHOUSE ISSUE NOTE - CARPITURE(1)` (1004) and `WAREHOUSE ISSUE NOTE - CARPITURE` (1015). Both show 13/12/2026 and CARPITURE. The latter replaces the earlier 1008 example in the plan. Both have seven populated rows. The separate blank Template is not a golden image.

Positions below are PDF points measured from the upper-left corner. Text y values are baselines. Word uses 20 twips per point and 12,700 EMUs per point. A4 portrait is 11906 × 16838 twips, exported at 595.32 × 841.92 pt. All four document margins are 720 twips (36 pt), with no gutter. Header and footer distances are 288 twips (14.4 pt). The 150 DPI Poppler raster is 1241 × 1754 px.

## Type and fixed elements

Word rounds nominal 11, 14, 16 and 26 pt to 11.04, 14.04, 15.96 and 26.04 pt in the PDF. Ink is #1A2A39. Black is #000000. The only visible Latin family is Cambria. The PDF also contains Aptos Regular 12 pt and Arial Regular and Bold in nonprinting runs. The renderer declares the faces locally. Chromium subsets fonts for the glyphs it actually paints. Cambria Regular and Hacen Tunisia match the supplied files byte for byte. Cambria Bold and Italic and both Arial faces come from Windows. Aptos Regular is already bundled.

| Element | Face and colour | PDF placement |
| --- | --- | --- |
| WAREHOUSE ISSUE NOTE | Cambria Bold 26.04, ink, 2 pt expanded tracking | x 126.98, y 91.58, centered |
| Date, No, To | Cambria Bold 15.96 black | starts 41.40, 239.45, 409.54 at y 132.38 |
| Colons, spaces, DD/MM/YYYY, customer | Cambria Regular 15.96 black | colons at 75.38, 259.37, 427.30 |
| Number | Cambria Regular 15.96 #EE0000 | x 267.05, y 132.38 |
| No. / Item / Picture / Quantity | Cambria Bold 15.96 #FFFFFF | centered at y 192.98 |
| 01 through 07 | Cambria Regular 11.04 ink | centered at x 54.24, baseline about 4 pt below cell center |
| Item | Cambria Bold 14.04 ink | centered lines 16.4 pt apart |
| Recipient | Hacen Tunisia 14.04 ink, bold | centered RTL paragraph below the name, about 18.2 pt after the last English baseline |
| Quantity | Cambria Bold 15.96 ink | x 513.03, except the paired-picture row uses 14.04 at the same x |
| Receipt | Cambria Italic 12 #808080 | x 92.78, y 694.54 or 695.26 |
| Signature labels | Cambria Regular 14.04 black | y 732.84 or 733.56 |
| Footer | Cambria 11.04 black, first sentence bold | x 36, y 785.28, 798.24 and 811.08 |
| Website | Cambria Bold 11.04 #467886 | x 36, underline at y 811.68, 118.70 × 0.84 |

The information strip uses columns 198, 166.5 and 158.3 pt, minimum height 39.55 pt. Black horizontal rules are 0.48 pt at y 106.22 and 146.30. The upper rule starts at x 36, the lower at 35.28, both end at 558.96. There are no vertical separators.

## Artwork

The default header is header2.xml. The other two headers carry watermark shapes. The original images in `src/pdf/assets` match both media packages. The first filename in each pair is from 1004.

| Purpose | DOCX media | Asset | Printed rectangle (x, y, width, height) |
| --- | --- | --- | --- |
| Header logo | image9.png / image8.png | en-logo.png | 251.90, 14.40, 90.83, 34.50 |
| Watermark | image8.png / image7.png | logo.png | 115.40, 342.80, 364.45, 137.95 |
| QR | image10.jpeg / image9.jpeg | QR.jpg | 514.40, 777.64, 48.05, 48.00 |

The 409 × 143 header logo stretches into its frame. Word resamples to 252 × 95. Two coincident VML watermark shapes use the 2531 × 958 artwork, gain 6554f and 13107f, both with blacklevel 29491f. The export uses washed-out 1012 × 383 images with darkest visible value about #F0F0F0, equivalent to 6% black on white. The renderer uses that opacity. Keep the watermark behind the grid, visible through empty cells.

## Table geometry

Table Grid defines single black 4-eighth-point rules (0.48 pt in the export). Side margins are 108 twips (5.4 pt) per side. Top and bottom cell margins are zero. Heading fill is #465469 from y 171.62 through 202.58. The heading height in XML is 620 twips (31 pt). Body rows have a minimum height of 1296 twips (64.8 pt), with about 65.3 pt between successive top rules.

| Layout | Nominal column widths in points | Vertical rule x values | Horizontal rule y values |
| --- | --- | --- | --- |
| 1004 | 36.05, 143.7, 252, 90 | 36, 72.14, 215.81, 467.86, 557.88 | 171.02, 202.58, 267.89, 333.17, 398.47, 463.87, 529.15, 594.46, 659.74 |
| 1015 | 36.05, 175.2, 220.5, 90 | 36, 72.14, 247.37, 467.86, 557.88 | 171.02, 202.58, 268.61, 333.89, 399.19, 464.47, 529.75, 595.06, 660.46 |

The samples have different grids. The fixed mapping uses the wider Item column throughout a note if any line has a recipient. Word places an en dash after the item, then a separate paragraph with RTL text. Bold is simulated in Word by filling and stroking Hacen Tunisia at 0.40114 pt. Chromium uses a single synthesized bold run for selectable text. Long items wrap to three lines, or two plus the recipient, with horizontal compression for overflow.

There is no numbering.xml in either DOCX. The serials are literal text. Each sheet repeats 01–07, the header, information strip, table heading, watermark and footer. Empty rows keep their serials. No totals or page numbers print. The last sheet alone carries the receipt and signatures.

## Pictures

The maximum content box after side margins is **241.2 × 64.8 pt** (85.09 × 22.86 mm) on 1004 and **209.7 × 64.8 pt** (73.98 × 22.86 mm) on 1015. At 96 CSS pixels per inch the maximum is 321.6 × 86.4 px, rounded up to 322 × 87 for the image service, which requests twice that resolution. These are capacity limits. The largest observed width is 135.26 pt and the largest observed height is 63.79 pt, on different images.

| 1004 row | DOCX media | Actual x, y | Printed width × height |
| --- | --- | --- | --- |
| 01 | image1.emf | 289.50, 204.70 | 103.21 × 60.95 |
| 02 | image2.emf | 305.25, 269.25 | 73.14 × 62.91 |
| 03 | image3.emf | 293.25, 335.30 | 97.17 × 60.94 |
| 04 | image4.emf | 303.75, 399.10 | 76.19 × 63.79 |
| 05 | image5.emf | 295.50, 465.75 | 92.36 × 61.80 |
| 06 | image6.emf | 313.50, 530.15 | 56.45 × 63.56 |
| 07 | image7.png | 305.82, 597.92 | 72.35 × 58.63 |

The single drawings are centered. Their EMF frames snap to a 0.75 pt grid. The first draws a 277-pixel bitmap within 280 logical pixels. The fixtures decode the original EMR_STRETCHDIBITS records, retain the print dimensions in JPEG resolution metadata and use the fake image store. Word independently sized these pictures. Unspecified density defaults to 192 pixels per inch. Shrink to the available height and then proportionally reduce the whole group to fit its width. Missing images contribute no visible content.

In 1015, rows 02–07 reuse the drawings from 1004 rows 01, 02, 05, 01, 05 and 06. The paired Queen Corner images in row 01 sit high because the Word cell contains another empty paragraph. They share a lower edge around y 250.1 and have no added space. The 431 × 242 JPEG is cropped to 431 × 150 starting at y 55, placed at (271.30, 203.05) at 135.26 × 47.05 pt. The 129 × 173 JPEG is cropped to 117 × 131 starting at (8, 23), placed at (406.60, 208.10) at 37.60 × 41.97 pt. Three pictures follow this same arrangement.

## Final block and footer

“I acknowledge receipt of the above goods in good condition and complete quantity.”

The signature strip has columns 153, 220.5 and 149.3 pt. The two rules are at 707.50 and 747.60 (1004) or 708.10 and 748.20 (1015), with the same left-edge offset as the information strip. Labels are “Approved By:” at x 41.40, “Warehouse Keeper:” at x 194.45 and “Driver:” at x 414.94.

The footer has the following line breaks.

```text
Thank you for choosing Italian Home Furniture. Visit our showroom or scan the QR code for
more products.
italianfurniture-eg.com | Cairo, Egypt
```

The website links to https://italianfurniture-eg.com/. The QR uses square wrapping and is offset by 478.4 pt from the column and 2.9 pt from the paragraph. Word crops the 350 × 350 JPEG by 13.683%, 13.678%, 13.375% and 13.593% (left, top, right, bottom), sampling the result at 133 × 133. Its right edge projects past the table. It does not cover text in these two exports. Keep the short second line and omit a phone number.

## Verification

Run `pnpm pdf:en:sample` for both PDFs in `out/`. Run `pnpm pdf:en:diff` for expected, actual, difference, side-by-side and 50% overlay images under `tests/output/en-picture/<number>/`. The full-page visual test uses Poppler at 150 DPI and pixelmatch with threshold 0.1 and anti-aliasing excluded. The mismatch must be strictly below 0.3%. A second check compares ink bounds for the header, each heading and body cell, the paired images individually, the receipt, signatures and footer within one raster pixel of Word. No reference PDF or page bitmap is used by the renderer.
