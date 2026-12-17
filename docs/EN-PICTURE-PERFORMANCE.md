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

## After hardening

Same fixture, method and machine. Each row is one observation.

| Lines | Picture cache | Confirm ms | Picture phase ms | Downloads | Chromium ms | PDF bytes |
| --- | --- | ---: | ---: | ---: | ---: | ---: |
| 7 | cold | 2536 | 25.2 | 7 | 2039 | 167137 |
| 7 | warm | 1745 | 8.1 | 0 | 1586 | 167133 |
| 14 | cold | 1896 | 44.7 | 14 | 1567 | 170437 |
| 14 | warm | 1819 | 8.7 | 0 | 1647 | 170435 |

The warm seven-line case meets both budgets. This run's warm confirm took 580 ms longer than baseline, with 518 ms of that increase in Chromium. The fixture shows no speedup on warm confirmation. Upload confirmation now schedules cache warming after the response. The render preset is already sized to the print box. Product.catalog is already indexed. The unique index on ProductImage(productId, position) supports queries by productId.

The product list call took 143.4 ms initially and 22.5 ms median over the next ten calls. The page now reads the catalog once and runs the missing-pictures query in parallel. The measured single-call time increased. The change removes the second sequential call on the page.

| Screen | Score | LCP ms | Total blocking ms | CLS | Transfer bytes |
| --- | ---: | ---: | ---: | ---: | ---: |
| Products | 66 | 4019 | 817 | 0 | 384083 |
| Seven-line draft review | 69 | 4117 | 696 | 0 | 391361 |

Both screens improved and remain 24 and 21 points short of 90. Lighthouse attributed about 1.19 s of main-thread script evaluation to each page under mobile emulation. The product list transferred 64.7 kB less after deferring closed edit forms. Review transferred a similar amount while blocking time fell by about 2.0 s. These are single lab runs on a shared Windows host. Live Cloudinary time and larger production catalogs still need pilot measurements.

## Chromium concurrency and memory

Three batches of 20 simultaneous submissions produced 60 PDFs with no errors. Batches took 17.10 s, 15.28 s and 13.15 s. The automated test checks one browser, a peak of two contexts and zero contexts remaining. After each batch, the memory harness waited 1.5 s and forced Node GC. Chromium process-tree private memory was 64.6, 65.3 and 64.4 MB. Node retained heap was 64.8, 65.1 and 65.2 MB. These samples show no sustained Chromium growth across the three batches. They cover fixture loads and post-batch memory.
