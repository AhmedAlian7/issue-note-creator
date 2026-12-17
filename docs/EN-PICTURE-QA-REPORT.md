# English picture QA report

## Verification

Tested on Windows with isolated Compose PostgreSQL, MailHog, Chromium, Poppler and fake picture and AI providers. The production build includes a client asset scan with a dummy Cloudinary credential. The scan found neither the configured value nor its variable name across 63 client scripts. Synthetic client assets containing the probe value or variable name each caused a nonzero exit.

| Word reference | Pixel difference at 150 DPI | Limit | Result |
| --- | ---: | ---: | --- |
| Arabic Template | 0.15211% | 0.20% | Pass |
| Arabic Sample-972 | 0.18960% | 0.20% | Pass |
| English 1004 | 0.23852% | 0.30% | Pass |
| English 1015 | 0.23926% | 0.30% | Pass |

The English comparisons also passed the one-pixel ink-edge checks. Automated pagination covers 8 and 14 lines, headers, final-page signatures, multiple pictures and selectable Arabic and English text. Both PDFs use their existing Word references and tolerances.

The outage tests cover timeout, 404 and 429 with blank picture cells. They assert a warning with product and image IDs, visibility in the admin list, and rejection of retry by a keeper. They check that a failed owner retry leaves the issued PDF in place and that a successful retry stores a separate superseding PDF with the original number, date, creator and printed names. The route tests also exercise anonymous requests and role checks. The image tests cover signed folder parameters, file-type inspection and deletion audits.

The renderer handled three batches of 20 concurrent submissions with zero errors and released all contexts. The automated test verifies the two-context limit. See the [performance measurements](EN-PICTURE-PERFORMANCE.md) for timing, memory and Lighthouse results.

## Known gaps

- Mobile Lighthouse reached 66 for the products list and 69 for the saved review page, 24 and 21 points below target. Warm confirmation and PDF size met their budgets in the fixture runs.
- The Cloudinary outage and audit exercises use test doubles. Live signing, CDN timings, export and restore, a real mobile microphone and OS sharing remain pilot checks. The owner retry is offered for notes issued with the new availability flag. Historical PDFs have no reliable indicator of which cells were empty.
- `pnpm audit --prod` reported two high-severity findings for [cross-spawn](https://github.com/advisories/GHSA-w3gc-668g-rf8f) and [unzipper](https://github.com/advisories/GHSA-2756-j7rr-9464), and one moderate finding for [glob](https://github.com/advisories/GHSA-c6wh-w8c3-cv3g). These are existing transitive dependencies of Prisma and ExcelJS. They remain open.
