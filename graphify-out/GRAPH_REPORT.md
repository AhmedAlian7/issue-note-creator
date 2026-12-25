# Graph Report - issue-note-creator  (2026-12-25)

## Corpus Check
- 355 files · ~304,306 words
- Verdict: corpus is large enough that graph structure adds value.

## Summary
- 1573 nodes · 4358 edges · 103 communities (87 shown, 16 thin omitted)
- Extraction: 99% EXTRACTED · 1% INFERRED · 0% AMBIGUOUS · INFERRED: 24 edges (avg confidence: 0.8)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `6559cc9f`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- [[_COMMUNITY_Community 0|Community 0]]
- [[_COMMUNITY_Community 1|Community 1]]
- [[_COMMUNITY_Community 2|Community 2]]
- [[_COMMUNITY_Community 3|Community 3]]
- [[_COMMUNITY_Community 4|Community 4]]
- [[_COMMUNITY_Community 5|Community 5]]
- [[_COMMUNITY_Community 6|Community 6]]
- [[_COMMUNITY_Community 7|Community 7]]
- [[_COMMUNITY_Community 8|Community 8]]
- [[_COMMUNITY_Community 9|Community 9]]
- [[_COMMUNITY_Community 10|Community 10]]
- [[_COMMUNITY_Community 11|Community 11]]
- [[_COMMUNITY_Community 12|Community 12]]
- [[_COMMUNITY_Community 13|Community 13]]
- [[_COMMUNITY_Community 14|Community 14]]
- [[_COMMUNITY_Community 15|Community 15]]
- [[_COMMUNITY_Community 16|Community 16]]
- [[_COMMUNITY_Community 17|Community 17]]
- [[_COMMUNITY_Community 18|Community 18]]
- [[_COMMUNITY_Community 19|Community 19]]
- [[_COMMUNITY_Community 20|Community 20]]
- [[_COMMUNITY_Community 21|Community 21]]
- [[_COMMUNITY_Community 27|Community 27]]
- [[_COMMUNITY_Community 28|Community 28]]
- [[_COMMUNITY_Community 29|Community 29]]
- [[_COMMUNITY_Community 30|Community 30]]
- [[_COMMUNITY_Community 31|Community 31]]
- [[_COMMUNITY_Community 32|Community 32]]
- [[_COMMUNITY_Community 33|Community 33]]
- [[_COMMUNITY_Community 34|Community 34]]
- [[_COMMUNITY_Community 35|Community 35]]
- [[_COMMUNITY_Community 36|Community 36]]
- [[_COMMUNITY_Community 37|Community 37]]
- [[_COMMUNITY_Community 38|Community 38]]
- [[_COMMUNITY_Community 39|Community 39]]
- [[_COMMUNITY_Community 40|Community 40]]
- [[_COMMUNITY_Community 41|Community 41]]
- [[_COMMUNITY_Community 42|Community 42]]
- [[_COMMUNITY_Community 43|Community 43]]
- [[_COMMUNITY_Community 44|Community 44]]
- [[_COMMUNITY_Community 45|Community 45]]
- [[_COMMUNITY_Community 46|Community 46]]
- [[_COMMUNITY_Community 47|Community 47]]
- [[_COMMUNITY_Community 48|Community 48]]
- [[_COMMUNITY_Community 49|Community 49]]
- [[_COMMUNITY_Community 51|Community 51]]
- [[_COMMUNITY_Community 52|Community 52]]
- [[_COMMUNITY_Community 53|Community 53]]
- [[_COMMUNITY_Community 54|Community 54]]
- [[_COMMUNITY_Community 55|Community 55]]
- [[_COMMUNITY_Community 56|Community 56]]
- [[_COMMUNITY_Community 57|Community 57]]
- [[_COMMUNITY_Community 58|Community 58]]
- [[_COMMUNITY_Community 59|Community 59]]
- [[_COMMUNITY_Community 60|Community 60]]
- [[_COMMUNITY_Community 61|Community 61]]
- [[_COMMUNITY_Community 62|Community 62]]
- [[_COMMUNITY_Community 63|Community 63]]
- [[_COMMUNITY_Community 64|Community 64]]
- [[_COMMUNITY_Community 65|Community 65]]
- [[_COMMUNITY_Community 66|Community 66]]
- [[_COMMUNITY_Community 67|Community 67]]
- [[_COMMUNITY_Community 68|Community 68]]
- [[_COMMUNITY_Community 69|Community 69]]
- [[_COMMUNITY_Community 70|Community 70]]
- [[_COMMUNITY_Community 71|Community 71]]
- [[_COMMUNITY_Community 72|Community 72]]
- [[_COMMUNITY_Community 73|Community 73]]
- [[_COMMUNITY_Community 74|Community 74]]
- [[_COMMUNITY_Community 75|Community 75]]
- [[_COMMUNITY_Community 76|Community 76]]
- [[_COMMUNITY_Community 77|Community 77]]
- [[_COMMUNITY_Community 78|Community 78]]
- [[_COMMUNITY_Community 79|Community 79]]
- [[_COMMUNITY_Community 80|Community 80]]
- [[_COMMUNITY_Community 81|Community 81]]
- [[_COMMUNITY_Community 82|Community 82]]
- [[_COMMUNITY_Community 83|Community 83]]
- [[_COMMUNITY_Community 84|Community 84]]
- [[_COMMUNITY_Community 85|Community 85]]
- [[_COMMUNITY_Community 86|Community 86]]
- [[_COMMUNITY_Community 87|Community 87]]
- [[_COMMUNITY_Community 88|Community 88]]
- [[_COMMUNITY_Community 89|Community 89]]
- [[_COMMUNITY_Community 90|Community 90]]
- [[_COMMUNITY_Community 91|Community 91]]
- [[_COMMUNITY_Community 92|Community 92]]
- [[_COMMUNITY_Community 93|Community 93]]
- [[_COMMUNITY_Community 94|Community 94]]
- [[_COMMUNITY_Community 95|Community 95]]
- [[_COMMUNITY_Community 96|Community 96]]
- [[_COMMUNITY_Community 97|Community 97]]
- [[_COMMUNITY_Community 98|Community 98]]
- [[_COMMUNITY_Community 99|Community 99]]
- [[_COMMUNITY_Community 100|Community 100]]
- [[_COMMUNITY_Community 101|Community 101]]
- [[_COMMUNITY_Community 102|Community 102]]

## God Nodes (most connected - your core abstractions)
1. `ar` - 116 edges
2. `authorize()` - 56 edges
3. `guard()` - 41 edges
4. `allowed()` - 29 edges
5. `scripts` - 26 edges
6. `currentUser()` - 25 edges
7. `normalize()` - 24 edges
8. `match()` - 24 edges
9. `PendingLink()` - 22 edges
10. `apply()` - 22 edges

## Surprising Connections (you probably didn't know these)
- `type()` --calls--> `button()`  [INFERRED]
  tests/e2e/english-sets.spec.ts → src/server/telegram/engine/index.ts
- `Fixture` --calls--> `match()`  [EXTRACTED]
  tests/fixtures/telegram/cases.ts → src/ai/matching.ts
- `deliverOnce()` --calls--> `send()`  [INFERRED]
  src/server/reports/delivery.ts → tests/unit/telegram.test.ts
- `preview()` --calls--> `button()`  [INFERRED]
  tests/e2e/english-sets.spec.ts → src/server/telegram/engine/index.ts
- `evaluate()` --calls--> `parseIssueText()`  [EXTRACTED]
  scripts/ai-eval-text.ts → src/ai/text/index.ts

## Import Cycles
- None detected.

## Communities (103 total, 16 thin omitted)

### Community 0 - "Community 0"
Cohesion: 0.05
Nodes (79): media, numbers, products, sampleEnglish(), render, GET, formatItemText(), renderArabicPdf() (+71 more)

### Community 1 - "Community 1"
Cohesion: 0.08
Nodes (23): For /graphify add and --watch, For /graphify query, For the commit hook and native CLAUDE.md integration, For --update and --cluster-only, /graphify, Honesty Rules, Interpreter guard for subcommands, Part A - Structural extraction for code files (+15 more)

### Community 2 - "Community 2"
Cohesion: 0.09
Nodes (23): dependencies, cloudinary, csv-parse, exceljs, @fontsource-variable/cairo, grammy, next, @node-rs/argon2 (+15 more)

### Community 3 - "Community 3"
Cohesion: 0.17
Nodes (17): cairo, detail, draft(), englishLines(), fields(), issue(), Note, Origin (+9 more)

### Community 4 - "Community 4"
Cohesion: 0.10
Nodes (19): compilerOptions, allowJs, esModuleInterop, incremental, isolatedModules, jsx, lib, module (+11 more)

### Community 5 - "Community 5"
Cohesion: 0.14
Nodes (18): VoiceResult, OfflineRecorder(), useOnline(), deleteDraft(), EditorDraft, enqueue(), listDrafts(), putDraft() (+10 more)

### Community 6 - "Community 6"
Cohesion: 0.14
Nodes (17): Catalog, defaults, Entry, Extraction, phrase, score, thresholds, Transcriber (+9 more)

### Community 7 - "Community 7"
Cohesion: 0.20
Nodes (9): AI voice matching design, Architecture and tech stack, Core features: creating a note, Delivery phases, risks and decisions, features for more automation and ease, Overview, Owner features: reports and dashboard, Roles and permissions (+1 more)

### Community 8 - "Community 8"
Cohesion: 0.08
Nodes (26): scripts, ai:eval, ai:eval:text, build, db:backfill-product-sets, db:migrate-pdfs, db:seed, dev (+18 more)

### Community 9 - "Community 9"
Cohesion: 0.18
Nodes (10): Deploy for free, English notes with pictures, Offline drafts and sharing, Prerequisites, Production deployment, Run checks, Run locally, Run locally against Neon (+2 more)

### Community 10 - "Community 10"
Cohesion: 0.22
Nodes (8): graphify reference: extra exports and benchmark, Step 6b - Wiki (only if --wiki flag), Step 7 - Neo4j export (only if --neo4j or --neo4j-push flag), Step 7a - FalkorDB export (only if --falkordb or --falkordb-push flag), Step 7b - SVG export (only if --svg flag), Step 7c - GraphML export (only if --graphml flag), Step 7d - MCP server (only if --mcp flag), Step 8 - Token reduction benchmark (only if total_words > 5000)

### Community 11 - "Community 11"
Cohesion: 0.18
Nodes (10): Coding rules, Definition of Done, Folder layout, graphify, Interface, Local development, Production, Repository guide (+2 more)

### Community 12 - "Community 12"
Cohesion: 0.50
Nodes (3): For /graphify add, For --watch, graphify reference: add a URL and watch a folder

### Community 13 - "Community 13"
Cohesion: 0.50
Nodes (3): For git commit hook, For native CLAUDE.md integration, graphify reference: commit hook and native CLAUDE.md integration

### Community 14 - "Community 14"
Cohesion: 0.50
Nodes (3): For /graphify explain, For /graphify path, graphify reference: query, path, explain

### Community 15 - "Community 15"
Cohesion: 0.50
Nodes (3): For --cluster-only, For --update (incremental re-extraction), graphify reference: incremental update and cluster-only

### Community 27 - "Community 27"
Cohesion: 0.33
Nodes (5): Images and footer, Page and table geometry, Rendering and comparison, Text, Warehouse issue note template

### Community 28 - "Community 28"
Cohesion: 0.22
Nodes (8): أطقم الإذن البالصور, إذن بالصور, إنشاء إذن صرف, استخدام بوت تيليجرام, التأكيد والمشاركة, دليل أمين المخزن, عند انقطاع الإنترنت, مراجعة البنود

### Community 29 - "Community 29"
Cohesion: 0.12
Nodes (31): base, company, defaultCompany, defaultSchedule, field, frequencies, reportSchedule, Schedule (+23 more)

### Community 30 - "Community 30"
Cohesion: 0.25
Nodes (3): ManualShareSender, NoteSender, whatsappBusinessSender

### Community 31 - "Community 31"
Cohesion: 0.09
Nodes (21): 1. Create the Neon database, 2. Create the Cloudflare API token, 3. Create the Resend key, 4. Create the Netlify site, 5. Create the first account, 6. Migrate existing data, 7. Connect GitHub Actions, 8. Verify the live site (+13 more)

### Community 32 - "Community 32"
Cohesion: 0.10
Nodes (21): devDependencies, @axe-core/playwright, dotenv, esbuild, eslint, eslint-config-next, eslint-config-prettier, pixelmatch (+13 more)

### Community 33 - "Community 33"
Cohesion: 0.25
Nodes (7): engines, node, name, packageManager, private, type, version

### Community 34 - "Community 34"
Cohesion: 0.15
Nodes (12): Back up and restore, Backfill product sets, Configure and start, Deploy on Ubuntu with Docker Compose, Export and restore originals, Install Docker, Link or revoke a keeper, Product pictures (+4 more)

### Community 37 - "Community 37"
Cohesion: 0.14
Nodes (23): ExportLink(), FeedRefresh(), Dashboard(), dates(), dayLabel, driver(), number, signed (+15 more)

### Community 38 - "Community 38"
Cohesion: 0.40
Nodes (4): Color palette, Italian Home Furniture — Website Branding Brief, Logo and photography, Typography and layout

### Community 41 - "Community 41"
Cohesion: 0.16
Nodes (18): CsvRow, imageMime, imageSize, ImportProduct, matchFile(), Picture, Upload, Bulk() (+10 more)

### Community 42 - "Community 42"
Cohesion: 0.32
Nodes (7): CatalogForm(), Entity, Piece, RecordFields, StateButton(), useMutation(), InlineFeedback()

### Community 43 - "Community 43"
Cohesion: 0.06
Nodes (35): API and role coverage, Coding standards for the refactor, Current architecture and data flow, Data integrity and migrations, Defensive security review, Design system and responsive rules, Improve maintainability and interaction quality, P0-01 Require verified account enrollment (+27 more)

### Community 44 - "Community 44"
Cohesion: 0.20
Nodes (17): converse(), log, requests, redeem(), handleUpdate(), acceptUpdate(), message, projectUpdate() (+9 more)

### Community 45 - "Community 45"
Cohesion: 0.13
Nodes (25): Selection, match(), normalize(), words(), Parsed, parseVoice(), verifyLine(), recoverQuantity() (+17 more)

### Community 46 - "Community 46"
Cohesion: 0.07
Nodes (26): Annotation conventions, Expected issue note, Expected issue note, Expected issue note, Expected issue note, Expected issue note, Expected issue note, Expected issue note (+18 more)

### Community 47 - "Community 47"
Cohesion: 0.08
Nodes (23): 10. Setup you must do (outside the code), 11. Testing plan, 12. Delivery phases, 13. Risks and decisions, 1. Goal and scope, 2.1 Example input (from your message), 2.2 Flow, 2.3 Sample dialogue (+15 more)

### Community 48 - "Community 48"
Cohesion: 0.07
Nodes (49): EditCatalogRow(), Archive(), Destination, Navigation(), Wordmark(), WorkspaceLayout(), config, reportTimer() (+41 more)

### Community 51 - "Community 51"
Cohesion: 0.15
Nodes (22): extractEdits(), names, parseQuantity(), quantityTokens, tens, values, directAnswer(), instructions (+14 more)

### Community 52 - "Community 52"
Cohesion: 0.10
Nodes (17): fixtureSpeech, name, owner, routes, login(), pdfRows(), preview(), type() (+9 more)

### Community 53 - "Community 53"
Cohesion: 0.18
Nodes (10): Decisions and scope, Design: data model and pictures, English Picture Note – Plan and Codex Prompts, Prompt E1: Templates, catalogs and data model, Prompt E2: Cloudinary and product picture management, Prompt E3: The English picture PDF renderer, Prompt E4: Arabic input to English note, Prompt E5: Hardening, performance and QA (+2 more)

### Community 54 - "Community 54"
Cohesion: 0.33
Nodes (4): customers, products, accounts, customers

### Community 55 - "Community 55"
Cohesion: 0.25
Nodes (7): Automated checks, Bot token, Cloudflare Workers staging, Credential handling, Live acceptance still pending, Production Compose, Telegram production QA report

### Community 56 - "Community 56"
Cohesion: 0.16
Nodes (13): pictureExtraction, selections, EditContext, edits, pictureEdits, catalogData(), extractPicture(), HttpFailure (+5 more)

### Community 57 - "Community 57"
Cohesion: 0.11
Nodes (24): aliases, customerInput, customNoteNumber, draftTimestamp, draftUpdate, id, name, noteInput (+16 more)

### Community 58 - "Community 58"
Cohesion: 0.09
Nodes (48): applyCandidate(), button(), buttonActions, changeQuestion(), close(), handle(), questionId(), questionsFor() (+40 more)

### Community 59 - "Community 59"
Cohesion: 0.18
Nodes (10): Acceptance and verification, Current experience, Delivery sequence, Frontend structure, Italin app redesign plan, Keeper journey, Proposed information architecture, Recommendation (+2 more)

### Community 60 - "Community 60"
Cohesion: 0.23
Nodes (12): saveConfirmationJob(), sendConfirmation(), deliverOnce(), addressOf(), Mail, MailAttachment, MailResult, resend() (+4 more)

### Community 61 - "Community 61"
Cohesion: 0.12
Nodes (28): normalizeArabic(), SetComponent, Editor(), noteFields(), Props, IssueReview(), previewDate, NoteLine() (+20 more)

### Community 62 - "Community 62"
Cohesion: 0.14
Nodes (13): API response times, Bundle and assets, Database statements, Implementation and verification after approval, Implementation measurements, Measurement setup, Mobile browser measurements, Mobile Lighthouse and transfer (+5 more)

### Community 63 - "Community 63"
Cohesion: 0.33
Nodes (3): Env, worker, env

### Community 64 - "Community 64"
Cohesion: 0.15
Nodes (18): audit(), snapshot(), botEnabled(), generateLink(), revokeLink(), setEnabled(), telegramAdmin(), generate() (+10 more)

### Community 65 - "Community 65"
Cohesion: 0.15
Nodes (13): dispatch(), post(), sweepSessions(), conversation(), main(), fixtures, catalog, getProducer() (+5 more)

### Community 66 - "Community 66"
Cohesion: 0.50
Nodes (3): English picture QA report, Known gaps, Verification

### Community 67 - "Community 67"
Cohesion: 0.40
Nodes (4): Configure and deploy, Register and verify, Runtime and persistence, Telegram staging on Cloudflare Workers

### Community 68 - "Community 68"
Cohesion: 0.11
Nodes (30): Extractor, normalizeArabic(), parseNotes(), evaluate(), Fixture, Item, menon, missing (+22 more)

### Community 69 - "Community 69"
Cohesion: 0.16
Nodes (15): findDuplicate(), Frequency, Item, ReportNote, date, emailHtml(), emailSubject(), escape() (+7 more)

### Community 70 - "Community 70"
Cohesion: 0.14
Nodes (9): CloudinaryStore, Config, delivery(), Info, parameters(), Preset, remote(), resource (+1 more)

### Community 72 - "Community 72"
Cohesion: 0.17
Nodes (11): ArchiveSearch(), PendingIndicator(), PendingLink(), SearchForm(), Props, SubmitButton(), ar, ArchiveRow (+3 more)

### Community 73 - "Community 73"
Cohesion: 0.24
Nodes (10): imageRoute(), suggestNames(), input, POST, signing, apiRoute(), boundedJson(), withRequestId (+2 more)

### Community 74 - "Community 74"
Cohesion: 0.22
Nodes (5): Chart(), Days, ChartDay, ReportPlot, Bucket

### Community 75 - "Community 75"
Cohesion: 0.15
Nodes (20): cleanupImageCache(), pdfSize(), authorizeInitialUpload(), cleanupImages(), confirmUpload(), discard(), editPictures(), fakeUpload() (+12 more)

### Community 76 - "Community 76"
Cohesion: 0.31
Nodes (7): aliases, importProducts(), invalid(), name, parseProducts(), PictureError, normalizedFile()

### Community 77 - "Community 77"
Cohesion: 0.22
Nodes (8): Artwork, English picture issue note, Final block and footer, Pictures, Sources and units, Table geometry, Type and fixed elements, Verification

### Community 78 - "Community 78"
Cohesion: 0.18
Nodes (7): FakeTelegramApi, Keyboard, retryable(), retryAfter(), sleep(), telegramApi, withTelegramRetry()

### Community 79 - "Community 79"
Cohesion: 0.17
Nodes (17): missingProducts(), imageStore, archiveStatus(), confirmNote(), createDraft(), duplicateNote(), issueTransaction(), listNotes() (+9 more)

### Community 80 - "Community 80"
Cohesion: 0.31
Nodes (8): changeCatalog(), Actor, authorize(), printName, spokenName, suggestPrintName(), checkSetNames(), POST

### Community 81 - "Community 81"
Cohesion: 0.27
Nodes (10): GET, notePdfDisposition(), getNote(), GET, hasPdf(), readPdf(), removePdfFile(), savePdf() (+2 more)

### Community 82 - "Community 82"
Cohesion: 0.23
Nodes (11): transcriptInput, fixtureEdits(), POST, noteTemplate, POST, allowVoiceRequest(), boundedBlob(), InputFailure (+3 more)

### Community 84 - "Community 84"
Cohesion: 0.32
Nodes (10): register(), registerWebhook(), telegramClient(), allowedUpdates, redact(), registerTelegramWebhook(), telegramConfigured(), telegramHealth() (+2 more)

### Community 85 - "Community 85"
Cohesion: 0.20
Nodes (11): Asset, cached(), cleanCache(), defaultSize, key(), limited(), pending, queue (+3 more)

### Community 86 - "Community 86"
Cohesion: 0.24
Nodes (10): groqExtractor, groqTranscriber, ProviderQuotaExhausted, textCases, directory, fixture, fixtures, catalog (+2 more)

### Community 87 - "Community 87"
Cohesion: 0.29
Nodes (6): auditImages(), cloudinaryAudit(), page, Row, folder(), rows

### Community 88 - "Community 88"
Cohesion: 0.43
Nodes (4): metadata, RootLayout(), Home(), RegisterWorker()

### Community 89 - "Community 89"
Cohesion: 0.33
Nodes (5): أصناف بدون صور, إضافة صنف, استيراد مجموعة, تجهيز الصور وتعديلها, دليل إدارة صور الأصناف

### Community 90 - "Community 90"
Cohesion: 0.40
Nodes (4): إدارة الصور, إعداد الخادم, الاستيراد, صور أصناف الإذن الإنجليزي

### Community 91 - "Community 91"
Cohesion: 0.40
Nodes (4): After hardening, Baseline before edits · 05e180c · 16 December 2026, Chromium concurrency and memory, English picture performance

### Community 94 - "Community 94"
Cohesion: 0.33
Nodes (11): cairoDay(), clock, dashboardComparison(), daysIn(), formatter, preset(), previous(), reportPeriod() (+3 more)

### Community 95 - "Community 95"
Cohesion: 0.17
Nodes (11): ActionButton(), filters, notePdfName(), command(), CommandError, CounterResult, NoteResult, PdfPreview() (+3 more)

### Community 96 - "Community 96"
Cohesion: 0.40
Nodes (3): env, require, url

### Community 97 - "Community 97"
Cohesion: 0.16
Nodes (13): settings(), saveTelegram(), numbers, TelegramSettingsForm(), Client, keys, loadTelegramSettings(), previewModes (+5 more)

### Community 98 - "Community 98"
Cohesion: 0.43
Nodes (3): allocateNumber(), nextNoteNumber(), NoteNumberTooLow

### Community 99 - "Community 99"
Cohesion: 0.24
Nodes (11): noteNumberText, find(), issuedNoteById(), issuedNoteByNumber(), recentIssuedNotes(), scope(), PdfTarget, IssuedNote (+3 more)

### Community 100 - "Community 100"
Cohesion: 0.57
Nodes (5): GET, csv(), notes(), workbook(), rangeSchema

### Community 101 - "Community 101"
Cohesion: 0.60
Nodes (3): canColorRemark(), Remark, RemarkFields()

## Knowledge Gaps
- **502 isolated node(s):** `owner`, `name`, `Env`, `nextConfig`, `name` (+497 more)
  These have ≤1 connection - possible missing edges or undocumented components.
- **16 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `ar` connect `Community 72` to `Community 0`, `Community 5`, `Community 29`, `Community 37`, `Community 41`, `Community 42`, `Community 44`, `Community 45`, `Community 48`, `Community 51`, `Community 52`, `Community 56`, `Community 57`, `Community 58`, `Community 60`, `Community 61`, `Community 64`, `Community 65`, `Community 68`, `Community 69`, `Community 70`, `Community 73`, `Community 74`, `Community 75`, `Community 76`, `Community 82`, `Community 83`, `Community 86`, `Community 88`, `Community 92`, `Community 95`, `Community 97`, `Community 99`, `Community 100`, `Community 101`?**
  _High betweenness centrality (0.091) - this node is a cross-community bridge._
- **Why does `authorize()` connect `Community 80` to `Community 64`, `Community 97`, `Community 3`, `Community 99`, `Community 6`, `Community 73`, `Community 75`, `Community 76`, `Community 79`, `Community 48`, `Community 81`, `Community 82`, `Community 85`, `Community 57`, `Community 29`, `Community 94`?**
  _High betweenness centrality (0.011) - this node is a cross-community bridge._
- **Why does `CloudinaryStore` connect `Community 70` to `Community 85`, `Community 79`?**
  _High betweenness centrality (0.006) - this node is a cross-community bridge._
- **What connects `owner`, `name`, `Env` to the rest of the system?**
  _502 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `Community 0` be split into smaller, more focused modules?**
  _Cohesion score 0.051018465638682654 - nodes in this community are weakly interconnected._
- **Should `Community 1` be split into smaller, more focused modules?**
  _Cohesion score 0.08333333333333333 - nodes in this community are weakly interconnected._
- **Should `Community 2` be split into smaller, more focused modules?**
  _Cohesion score 0.08695652173913043 - nodes in this community are weakly interconnected._