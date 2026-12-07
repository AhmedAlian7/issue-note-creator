# Performance improvement plan

Baseline collected on 2 December 2026 from checkout `ba81e7e`. The product goal is a reviewed, numbered note with its PDF ready to share in under 60 seconds from opening the app.

## Measurement setup

- Next.js 16.4.6 production build on Node 22.15.0, Windows, Ryzen 5 7535HS, 12 logical CPUs and approximately 7 GiB RAM. The app and PostgreSQL 17 ran locally. An isolated fixture began with 5,000 confirmed notes, 25,000 lines, five customers and 30 products. Synthetic keeper and owner sessions exercised the normal authorization paths.
- Lighthouse 13.6.0 used its mobile profile and a fresh browser context per screen. These are single-run diagnostic results. The API and SQL probes were small serial samples. The stand-alone PDF and API measurements overlapped on the same host, so confirm their timing on an otherwise idle machine before estimating production capacity.
- The local API used a deterministic AI provider. The live provider was timed separately with a synthetic 3.76-second English clip and a synthetic Egyptian Arabic text fixture. The English clip profiled latency. A representative Arabic recording and production-like network and database are required for the acceptance baseline.
- Before any fix, repeat the baseline with identical bounds, date range, fixture, device settings and app revision. For Lighthouse run five fresh contexts per screen and report medians. For API use at least 30 successful requests per operation, record first request separately, retain failures and status counts, and report median and p95. Pace voice requests within the active rate limits. Collect production timings on staging with sanitized fixtures, and compare database warm and wake-up behavior.

## Mobile Lighthouse and transfer

Times are in milliseconds. Transfer is in KiB and includes network overhead. Home is the keeper's `/workspace`. The dashboard and archive use an owner session.

| Screen                  | Score |   FCP |   LCP | Speed index |    TBT |    CLS | Document TTFB | Total transfer |
| ----------------------- | ----: | ----: | ----: | ----------: | -----: | -----: | ------------: | -------------: |
| Login                   |    91 |   888 |   898 |       1,807 |    373 |  0.002 |           420 |            324 |
| Keeper home             |    82 | 1,590 | 3,562 |       2,671 |    350 | <0.001 |            91 |            398 |
| Keeper review, timespan |    99 |     — |     — |           — |     81 |  0.020 |             — |            1.4 |
| Archive, unfiltered     |    42 | 2,010 | 5,863 |       5,979 | 13,399 | <0.001 |            20 |            579 |
| Dashboard overview      |    87 |   810 | 3,644 |       1,738 |    201 | <0.001 |            29 |            471 |
| Dashboard trends        |    92 | 1,440 | 1,440 |       1,939 |    350 |      0 |            12 |            458 |

Review is a client-side state on `/workspace`. One typed-fixture transition measured 821 ms from the automation starting the click to the matched row becoming visible, with 95 ms lab INP and 1.4 KiB total transfer. The 821 ms includes locator scheduling. For the repeated baseline, timestamp the click and visible state inside the browser. The timespan score uses a different set of audits from navigation. Use Lighthouse Timespan from submitting text or stopping a seeded recording until the matched lines and controls appear. Report TBT and CLS where Lighthouse provides them, plus interaction-to-visible-review from the browser trace. Navigation paint and document response metrics apply to the workspace entry. For archive, the 20 ms document timing covers the first byte of a streamed response. The decoded document was **7.44 MiB**, with **251 KiB** transferred.

| Screen             | Target score ≥ | FCP ≤ | LCP ≤ | Speed index ≤ | TBT ≤ | CLS ≤ | Document TTFB ≤ | Transfer ≤ KiB |
| ------------------ | -------------: | ----: | ----: | ------------: | ----: | ----: | --------------: | -------------: |
| Login              |             95 | 1,000 | 1,200 |         1,700 |   150 |  0.05 |             250 |            245 |
| Keeper home        |             90 | 1,500 | 2,500 |         2,200 |   200 |  0.05 |             150 |            290 |
| Archive            |             90 | 1,500 | 2,500 |         2,500 |   250 |  0.05 |             150 |            260 |
| Dashboard overview |             90 | 1,200 | 2,500 |         1,800 |   175 |  0.05 |             150 |            275 |
| Dashboard trends   |             92 | 1,500 | 2,000 |         2,000 |   200 |  0.05 |             150 |            400 |

Review targets are ≤300 ms from submit to visible controls with fake AI, ≤4.5 s p95 after upload with live AI for recordings up to 30 seconds, ≤200 ms TBT, ≤0.05 CLS, ≤100 ms lab INP, ≥95 timespan score and ≤2 KiB non-JS transfer for this same fixture transition. For archive also require ≤250 KiB decoded document and ≤45 KiB transferred document on the 5,000-note fixture. Check on the first page and while navigating or filtering. Capture the final route and verify the expected screen renders under its real role.

### Bundle and assets

| Initial route JavaScript   | Chunks | Decoded KiB | Transferred KiB | Target transferred KiB |
| -------------------------- | -----: | ----------: | --------------: | ---------------------: |
| Login                      |     11 |         487 |             155 |                   ≤150 |
| Keeper home / review entry |     14 |         608 |             194 |                   ≤170 |
| Archive                    |     12 |         490 |             157 |                   ≤150 |
| Dashboard overview         |     13 |         894 |             275 |                   ≤170 |
| Dashboard trends           |     13 |         894 |             275 |                   ≤240 |

The production build emits **56 JS chunks, 1,978 KiB decoded and 609 KiB gzip** across all routes and lazy chunks. Track that inventory on each build with the same gzip settings. Budget ≤56 chunks, ≤1,978 KiB decoded and ≤609 KiB gzip as regression guardrails. A split can exceed the chunk-count guardrail if the route transfer and measured interaction improve. The common eager wordmark costs **86 KiB** transferred at a rendered 160 × 61 CSS pixels. Two Cairo font files cost **64 KiB** combined. Target ≤20 KiB for the wordmark and ≤45 KiB for the font files loaded on first paint, subject to Arabic rendering checks. The common CSS is **26 KiB decoded / 7.4 KiB transferred**. Budget ≤26 KiB decoded and ≤8 KiB transferred. Evaluate per-route JS, CSS, image and font requests in the same cold Lighthouse traces. Also record incremental JS on first review and set a ≤35 KiB transfer budget there.

## API response times

Measured on loopback from request start through the complete successful response body, including framework and local HTTP overhead. Local p95 is the nearest-rank result, which is the maximum for these samples. All timed requests returned their expected success status. CSV and XLSX covered 30 days and their prior comparison period. Each confirm produced a one-line note and a persisted PDF. The first create and confirm were separated from their warm distributions.

| Endpoint and operation                                  | Warm n | Median / p95 ms | Target median / p95 ms |
| ------------------------------------------------------- | -----: | --------------: | ---------------------: |
| POST `/api/warehouse`, create                           |     11 |         45 / 78 |               ≤45 / 90 |
| POST `/api/warehouse`, edit                             |     12 |        57 / 108 |              ≤55 / 100 |
| POST `/api/warehouse`, confirm                          |     11 |   1,619 / 2,264 |           ≤900 / 1,500 |
| GET `/api/notes/[id]/pdf`, existing PDF                 |     12 |         41 / 65 |               ≤45 / 80 |
| POST `/api/voice/parse`, text, fake provider            |      3 |         35 / 42 |               ≤35 / 60 |
| POST `/api/voice/parse`, audio-body path, fake provider |      3 |         23 / 27 |               ≤30 / 60 |
| POST `/api/voice/edit`, typed correction, fake provider |      3 |         19 / 30 |               ≤30 / 60 |
| GET `/api/reports/export`, CSV                          |     12 |       444 / 688 |             ≤250 / 500 |
| GET `/api/reports/export`, XLSX                         |     12 |     535 / 1,915 |             ≤400 / 900 |

First create was **2,630 ms** and first confirm **2,672 ms**. Targets are ≤1,000 ms and ≤2,000 ms respectively when starting a fresh app process against a warm DB. Correlate loopback results with the existing structured API request durations and add phase attribution after approval. Exercise three simultaneous, distinct confirmations with a p95 target of ≤4 s to expose counter-lock wait. Check final numbers, durable PDFs and idempotent retries. Time sign-in separately from the login navigation audit as part of the repeated baseline. Use ≤700 ms p95 for PIN submit to authorized landing on the local profile.

## Database statements

These are measured Prisma query events for the actual service statements, including driver/bind/transfer overhead. Each shape has eight executions. The maximum includes the first execution. The hosted database and production-volume data were outside this run. PostgreSQL's `pg_stat_statements` is unavailable on the current instance without preloading the extension.

| Query shape                                                        | Approximate median / max ms | Target median / p95 ms |
| ------------------------------------------------------------------ | --------------------------: | ---------------------: |
| Report product relation with repeated product IDs in the `IN` list |                   180 / 390 |               ≤35 / 80 |
| Archive text and product search with relation predicates           |                   145 / 728 |              ≤55 / 120 |
| Report note lines by parent note IDs, ordered by position          |                   140 / 428 |              ≤55 / 120 |
| Archive confirmed note rows and line counts                        |                   119 / 387 |               ≤35 / 90 |
| Archive PDF metadata by note IDs                                   |                    79 / 384 |               ≤20 / 60 |
| Keeper latest ten notes                                            |                     32 / 60 |               ≤25 / 50 |
| Keeper shortcut customer grouping                                  |                      8 / 15 |                ≤8 / 15 |

PostgreSQL replay of seven executions per captured SELECT produced the following server-side medians. The text/product fixture returned zero rows and still touched 37,330 shared buffers, so repeat with both selective matches and misses. The report product lookup bound 16,763 parameters to return 30 rows.

| Query shape                                 | Planning / execution median ms | Planning / execution median target ms |
| ------------------------------------------- | -----------------------------: | ------------------------------------: |
| Archive text and product search             |                  1.19 / 109.13 |                               ≤3 / 40 |
| Archive confirmed note rows and line counts |                   0.36 / 35.48 |                               ≤2 / 10 |
| Archive PDF metadata                        |                   4.70 / 20.48 |                                ≤2 / 5 |
| Report note lines                           |                  17.20 / 26.27 |                               ≤6 / 18 |
| Report product relation                     |                   22.71 / 9.56 |                                ≤5 / 5 |
| Keeper latest ten notes                     |                   0.30 / 26.55 |                               ≤1 / 10 |
| Keeper shortcut customer grouping           |                    0.27 / 5.16 |                                ≤1 / 6 |

Replay the captured SELECTs with their bind values and `EXPLAIN (ANALYZE, BUFFERS)`. Record planning time, execution time, rows, buffer hits and scan/sort type. Compare statement timings and total service duration across the same dataset and a 10× fixture, using a mix of keepers, customers and selective searches. Track both SQL execution and rows transferred. Require archive work to be bounded by page size for unfiltered requests. For reports, record rows materialized and unique IDs sent in relation lookup queries.

## PDF and AI stages

| PDF stage                                                             | Baseline                       | Target                          |
| --------------------------------------------------------------------- | ------------------------------ | ------------------------------- |
| Five-line PDF, first process render                                   | 3,563 ms                       | ≤2,000 ms                       |
| Five-line PDF, five subsequent renders                                | 1,620 ms median / 1,973 ms max | ≤850 ms median / 1,300 ms p95   |
| Fifteen-line PDF, five subsequent renders                             | 1,535 ms median / 1,631 ms max | ≤1,100 ms median / 1,600 ms p95 |
| Template construction, five warm samples                              | 0.25–0.38 ms                   | ≤1 ms p95                       |
| Chromium context, content, print and context close, five warm samples | 1,840 ms median / 2,199 ms max | ≤800 ms median / 1,250 ms p95   |
| PDF library load/save proxy, five warm samples                        | 6.8 ms median / 8.4 ms max     | ≤15 ms p95                      |

The component timings came from separate calls using the existing renderer and PDF library. The load/save proxy excludes the small page-box loop. The total renderer timings include it and use the real profile. Time browser launch, render slot wait, context creation, content and asset readiness, print, context close, page normalization and storage independently before tuning. Use the approved one-page samples and a multipage fixture. Compare idle and concurrent runs, retain both cold and warm results, and verify page count and visual diff.

| AI stage                                                             | Baseline                          | Target p95                                   |
| -------------------------------------------------------------------- | --------------------------------- | -------------------------------------------- |
| Live transcription, 3.76-second synthetic English audio, 3 successes | 402 ms median / 1,070 ms max      | ≤1,500 ms on representative clips up to 30 s |
| Live extraction after audio, same 3 successes                        | 1,259 ms median / 1,284 ms max    | ≤2,000 ms                                    |
| Live audio pipeline, same 3 successes                                | 1,623 ms median / 2,329 ms max    | ≤4,000 ms                                    |
| Live extraction from Arabic text, 1 success                          | 2,361 ms                          | ≤2,000 ms                                    |
| Local validation and matching after live Arabic text extraction      | 0.77 ms on the successful request | ≤10 ms                                       |
| Fake audio pipeline, 7 warm runs                                     | 1.21 ms median / 1.59 ms max      | ≤5 ms                                        |
| Fake typed pipeline, 8 runs                                          | 0.83 ms median / 1.57 ms max      | ≤5 ms                                        |

A subsequent attempt in each live case hit provider HTTP 429. The three successful English-audio requests returned zero note lines. The one successful Arabic-text request returned one line. Count provider errors and valid drafts separately. Repeat with permissioned Egyptian Arabic fixtures of short and typical durations, tracking catalog load, upload, transcription, extraction, validation/matching, persistence and retries. Include attempts that are rate limited, set a ≤1% transient provider error budget at supported test load, and require no regression in fixture accuracy. Keep the product goal of ≥90% correct item matches without manual edits during the pilot. Measure the complete keeper journey on a mobile device with a fixed script and require it to finish in under 60 seconds, including recording and review.

## Ranked causes and changes

| Rank | Cause and measured evidence                                                                                                                                                                                                                                                                                                                      | Proposed change                                                                                                                                                                                                                                                                                                                                                                                                                               | Expected gain, effort and risk                                                                                                                                                                                                                                                                                       |
| ---- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1    | Archive loads all matching notes and renders every row. The 5,000-note archive produced 7.44 MiB decoded HTML/RSC, 13.4 s of TBT and a 42 score. Base rows and related PDF metadata each reached ~0.38 s.                                                                                                                                        | Fetch 25–50 rows via cursor pagination on `createdAt, id` with a narrow projection and bounded relation lookups. Verify sort and keeper scope, then use plans to test the matching status/sort and keeper/sort indexes. Profile product/remarks/customer filter predicates before a product relation index or trigram search migration.                                                                                                       | Aim for >95% less decoded document and >90% less TBT. Medium effort, medium risk. Test filters, stable pagination while rows change, role visibility, note links and audit behavior.                                                                                                                                 |
| 2    | Confirmation waits on Chromium printing and holds the shared numbering lock through issuance. Warm confirms had 1.62 s median and 2.26 s p95. Stand-alone Chromium work had a 1.84 s warm median.                                                                                                                                                | Keep existing Chromium reuse. Profile context, assets, print and queue, then reduce the dominant wait. Evaluate prewarming through existing readiness and caching invariant template assets. Preserve isolated contexts and atomic numbering. Consider a transaction change only if concurrent measurements demonstrate lock contention and an atomic, recoverable design preserves numbering and PDF durability.                             | Aim for 0.7–0.8 s off warm confirmation and ≤1.5 s p95. Medium effort and medium risk for renderer tuning, high risk for transaction redesign. Compare visual diffs, memory, concurrency and crash recovery.                                                                                                         |
| 3    | Provider calls dominate successful voice processing and quota errors interrupt it. Audio transcription and extraction together took 1.37–2.33 s. Arabic text extraction took 2.36 s on the one successful run, then a retry hit quota.                                                                                                           | Profile provider attempts and prompt size with Arabic audio. Trial concise structured prompts, executor/model settings and safe reuse of catalog context with explicit invalidation. Overlap independent work such as configuration or extraction prompt preparation where dependencies allow. Extraction needs transcription output, so sequence those provider calls. Keep correction and matching behavior covered by evaluation fixtures. | Trial a 15–25% reduction in provider time and fewer quota-related stalls via request reuse, compact prompts and bounded retry policy. Medium effort, medium-to-high accuracy and budget risk. Treat the estimate as provisional pending a representative baseline.                                                   |
| 4    | Initial assets and client execution slow home and dashboard. Both had ~3.6 s LCP. Dashboard overview and trends each shipped 275 KiB of JS. The overview imports its feed refresh from the same client module as Recharts. Home transfers 194 KiB of JS and records 350 ms TBT. The wordmark and two Cairo fonts add 150 KiB of shared transfer. | Separate feed refresh from charts and lazy-load charts on the trends view. Measure which review features can load only when used, and parallelize independent recent-note and catalog reads where safe. Encode the wordmark at suitable 1× and 2× sizes and verify an Arabic/Latin font subset or improved critical font loading. Compare script coverage and actual LCP elements before tuning priorities.                                   | Aim for ~100 KiB less dashboard overview JS, ~25 KiB less home JS and ~85 KiB less shared image/font transfer. Aim for ≤2.5 s LCP on home and overview. Medium effort, low-to-medium risk from lazy interaction and font fallback. Verify RTL, mixed-script names, offline shell, and mobile and desktop navigation. |
| 5    | Report hydration materializes a large comparison window in the app and repeats IDs in relation fetches. Product and line queries reached 390–428 ms, and XLSX had a 1.92 s sample.                                                                                                                                                               | Select only export/report fields, reuse distinct catalog lookups and aggregate totals in SQL where equivalent. Keep detail rows for exports that need them. Test a date/status index against representative query plans and use a focused index for recent ordering if the plan warrants it. Introduce a bounded report-data cache only if repeat measurements show value and freshness and authorization requirements can be met.            | Aim for ~195 ms lower CSV median and ~135 ms lower XLSX median, with fewer tail spikes. Medium effort, medium risk for calendar boundaries, version filtering and report freshness. Match current CSV/XLSX contents and time-zone semantics.                                                                         |

Targets are budgets, and the estimated gains overlap. Use the measured delta after each change to decide whether the next candidate merits implementation. Keep browser caching limited to public static assets and preserve private response and service-worker behavior.

## Implementation and verification after approval

1. Lock the repeatable baseline with a representative local and staging fixture. Preserve the raw reports and metrics outside version control. Add narrow instrumentation only where current data cannot attribute the delay.
2. Implement one logical change at a time, starting with archive pagination and projection. Re-run the impacted numbers and the complete keeper flow after each change. Address database indexes, PDF, AI and bundle reductions in separately reviewable steps. Record before/after values, status counts, or any regression with each commit.
3. Run `pnpm lint`, `pnpm typecheck`, `pnpm test`, `pnpm build`, and `pnpm test:e2e` for the mobile profile and again with `E2E_DESKTOP=1`. Run `pnpm pdf:diff` against both approved references and inspect the multi-page output. Exercise duplicate/retry, concurrent numbering, role filtering, offline queue and Arabic mixed-script rendering on the relevant steps.
4. Compare final results against every table and the 60-second keeper journey on a physical mobile device. If a budget is missed, retain the measured result and revisit the ranked cause before marking that item complete.

## Implementation measurements

These local before/after comparisons use the same synthetic dataset and endpoint payloads. Mobile Lighthouse figures are single-run diagnostics and can vary between runs. API medians and p95 use the same nearest-rank convention as the baseline.

| Metric                                     |         Baseline |        After |
| ------------------------------------------ | ---------------: | -----------: |
| Archive decoded initial document           |         7.44 MiB |       62 KiB |
| Archive Prisma base SELECT median          |           119 ms |         9 ms |
| Filtered archive Prisma base SELECT median |           145 ms |        58 ms |
| PDF five-line render warm median           |         1,620 ms |       482 ms |
| PDF fifteen-line render warm median        |         1,535 ms |       490 ms |
| Confirmation warm median / p95             | 1,619 / 2,264 ms | 477 / 847 ms |
| Confirmation first request                 |         2,672 ms |     1,703 ms |
| Draft create first request                 |         2,630 ms |     1,394 ms |
| Draft create warm median / p95             |       45 / 78 ms |   35 / 59 ms |
| Draft edit warm median / p95               |      57 / 108 ms |   40 / 77 ms |
| PDF download warm median / p95             |       41 / 65 ms |   24 / 75 ms |
| CSV export median / p95                    |     444 / 688 ms | 239 / 454 ms |
| XLSX export median / p95                   |   535 / 1,915 ms | 353 / 609 ms |
| Fake text parse median / p95               |       35 / 42 ms |   42 / 64 ms |
| Fake audio parse median / p95              |       23 / 27 ms |   24 / 47 ms |
| Fake typed correction median / p95         |       19 / 30 ms |   33 / 37 ms |
| Wordmark transfer                          |           86 KiB |       12 KiB |

The paginated archive limits the visible page to 25 rows and uses the creation time and ID as its cursor. It also restricts line-count lookups to the page. On the seeded database, candidate indexes for archive sorting, keeper sorting and line product lookup produced no material net improvement in replay. The unfiltered and filtered execution medians changed from 5.3 to 8.0 ms and from 47.9 to 53.9 ms with those candidate indexes, respectively. Revisit index selection with larger and more varied distributions.

A separate alternating comparison of report loaders showed a median of 303 ms before and 190 ms after, with identical report objects across the samples. Font bytes for local PDFs now come from memory inside the isolated browser context. The existing visual comparison measured differences of 0.15211% for the blank template and 0.18960% for Sample-972, both below the 0.2% tolerance. Confirmation and numbering still use the same transaction semantics.

Provider prompt and model changes remain pending a representative Egyptian Arabic audio benchmark. Transcription still supplies the transcript required by extraction. Cairo coverage and the offline-capable review editor remain in place while their transfer and latency targets are evaluated.

### Mobile browser measurements

| Screen             | Baseline score / LCP / TBT | December 2 after score / LCP / TBT | December 6 final score / LCP / TBT | Route JS transfer, baseline → final |
| ------------------ | -------------------------: | ---------------------------------: | ---------------------------------: | ----------------------------------: |
| Login              |       91 / 0.90 s / 373 ms |                98 / 2.28 s / 52 ms |             70 / 2.86 s / 1,197 ms |                       155 → 156 KiB |
| Keeper home        |       82 / 3.56 s / 350 ms |               89 / 3.16 s / 214 ms |               66 / 3.91 s / 932 ms |                       194 → 195 KiB |
| Archive            |    42 / 5.86 s / 13,399 ms |               95 / 2.73 s / 115 ms |               85 / 2.98 s / 390 ms |                       157 → 157 KiB |
| Dashboard overview |       87 / 3.64 s / 201 ms |               95 / 2.73 s / 114 ms |               73 / 3.27 s / 816 ms |                       275 → 159 KiB |
| Dashboard trends   |       92 / 1.44 s / 350 ms |               85 / 2.78 s / 421 ms |             67 / 3.33 s / 1,451 ms |                       275 → 278 KiB |

The December 6 runs used a fresh fixture with the same synthetic distribution. Lighthouse CPU benchmark indices were 469–663 for those navigations, versus 1,139–1,466 on December 2 after the changes. Use repeat runs under stable load to assess the remaining page timing targets. The final trends build starts requesting the 118 KiB chart chunk at 485 ms versus 707 ms in the previous lazy-chart build. The overview still excludes that chunk.

The final typed keeper review reached visible matched lines in 1,411 ms measured by the automation stopwatch, versus 821 ms in the baseline. The final timespan recorded a score of 90, TBT of 274 ms, lab INP of 193 ms, CLS of 0.020 and 1.4 KiB transferred. The browser CPU comparison applies to that run as well. Repeat with click and visible-state timestamps inside the browser before judging the review target.

The final production build emitted 57 JS chunks, 1,984 KiB decoded and 611 KiB gzip across all routes. This is one more chunk and approximately 2 KiB more gzip than the baseline while the dashboard overview entry itself transfers 116 KiB less JavaScript.

### Verification

The production build, lint and typecheck passed. On Node.js 24, all 15 Playwright tests passed in the mobile profile and all 15 passed in the desktop profile. Node.js 22.15 hit a dependency loader error during Playwright discovery on this machine. A separate browser smoke check confirmed two disjoint 25-row archive pages, return to the first page, and visible dashboard charts on seeded data.

Three simultaneous warm confirmations completed in 1.37 s, 2.54 s and 3.71 s, with distinct note numbers and a readable PDF for each. This meets the four-second budget for this trial. Repeat the concurrency test before treating it as a stable capacity estimate.

The final unit run passed all 231 tests with `pnpm test --maxWorkers=2 --testTimeout=15000` on Node.js 24. A Telegram test hit the default five-second timeout in the preceding run. The timeout override only applied to the verification command. The final `pnpm pdf:diff` run reproduced both reference results within the existing tolerance.

## Signed-in navigation follow-up

Six production-build trials per action used the same local 5,000-note fixture, synthetic owner session and Chromium Pixel 7 profile. Each trial opened the source route, waited for network idle, then timed the Playwright click through the first visible result. Catalog search also waited for the submitted URL. The mobile menu was open before timing the dashboard link. These medians include browser automation overhead and exclude WAN latency.

| Interaction | Before | Final | Full document navigations, before → final | Local regression target |
| --- | ---: | ---: | ---: | --- |
| Clear archive filters from a no-match search and show note rows | 592 ms | 224 ms | 6/6 → 0/6 | ≤250 ms median, zero reloads |
| Submit product catalog search for `1` and show results | 277 ms | 110 ms | 6/6 → 0/6 | ≤150 ms median, zero reloads |
| Open owner dashboard from the archive menu and show today's issued count | 172 ms | 164 ms | 0/6 → 0/6 | ≤200 ms median, zero reloads |

The archive reset, catalog searches and custom report date range now use client-side navigation. The keeper and owner browser tests check that archive reset and catalog search retain the document and that Back restores the input. A separate browser check submitted a custom report range, confirmed that the document stayed loaded and verified that Back restored its previous dates.

The dashboard overview requests a count alongside its activity feed. Trends and exports still use the full report. Ten warm, alternating comparisons on a populated day returned 59 issued notes from both paths every time. Median server time for the total fell from 51 ms to 9 ms. Check count equality and a ≤15 ms median on the same fixture. The small dashboard click-time difference is within the spread of the six trials.

An intermediate build with an extra signed-in loading boundary took 389 ms median to open the dashboard. Removing it restored the faster transition. In one final slow-response check, delaying dashboard route requests by 700 ms produced visible Arabic navigation feedback at 68 ms and the count at 900 ms. The original sidebar stayed visible. Repeat this by delaying dashboard requests carrying the RSC header and checking for visible progress within 150 ms.

The production build, lint and typecheck passed. All 231 unit tests passed on Node.js 24 with one worker and a 15-second per-test timeout. An earlier two-worker run failed an assertion on the shared note counter. All 15 desktop and all 15 mobile browser tests passed after correcting a focus race when failed voice input opens the typed fallback. Both PDF references passed at their existing tolerance (Template 0.15211%, Sample-972 0.18960%).
