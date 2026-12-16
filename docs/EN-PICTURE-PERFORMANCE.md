# English picture performance

## Baseline before edits · 05e180c · 16 December 2026

Windows, Node 22.15, pnpm 11.25, local Compose PostgreSQL, fresh migrated test database, Playwright Chromium, file PDF storage. The harness ran from stdin. It created 14 English pieces with distinct upload IDs through the authenticated fake upload flow, using the seven JPEGs from sample 1004 twice. This allows PDF image deduplication on page two. There was no remote CDN traffic.

| Lines | Picture cache | Confirm ms | Picture phase ms | Downloads | Chromium ms | PDF bytes |
| --- | --- | ---: | ---: | ---: | ---: | ---: |
| 7 | cold | 2681 | 12.4 | 7 | 2298 | 167137 |
| 7 | warm | 1165 | 5.4 | 0 | 1068 | 167134 |
| 14 | cold | 1132 | 14.7 | 14 | 996 | 170438 |
| 14 | warm | 1164 | 6.8 | 0 | 1043 | 170436 |

One observation per cell in table order. Start Chromium with a health probe, use an empty cache directory for each length and reuse it for the next confirmation. Time confirmNote on a fresh draft through commit. Picture time spans the first fetchForPdf call through the last resolution, including parallel fake downloads and cache I/O. Warm runs spend 0 ms downloading. Chromium spans context creation through close. The first run includes first-page setup. Stage times are included in the total. Real Cloudinary latency and larger, transparent artwork need separate pilot measurements.

On the same 14 products, listCatalog(owner, "product", "", "ENGLISH_PICTURE") took 89.3 ms initially and a median 9.5 ms over ten subsequent calls including Prisma and relations. The admin page calls it twice even with no filter.

Lighthouse 12.8.2 performance category, default simulated mobile profile, production Next.js build on loopback, owner session, one navigation per URL. Both URLs returned 200 with New Berlin content and Lighthouse retained their paths. Fake thumbnails are inline. Scores are lab readings subject to host contention.

| Screen | Score | LCP ms | Total blocking ms | CLS | Transfer bytes |
| --- | ---: | ---: | ---: | ---: | ---: |
| /admin/products?catalog=ENGLISH_PICTURE | 53 | 4633 | 1322 | 0 | 448771 |
| /notes/{draftId} with seven lines | 49 | 4667 | 2720 | 0 | 391034 |

The warm seven-line confirmation and size already meet the 3000 ms and 1500000 byte budgets. Both screens miss 90. Priorities are reducing hidden form work, duplicate catalog reads and unnecessary image loading while keeping the print design and render limit intact.
