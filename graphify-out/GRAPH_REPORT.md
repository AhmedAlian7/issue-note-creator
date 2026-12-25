# Graph Report - issue-note-creator  (2026-12-26)

## Corpus Check
- 359 files · ~306,527 words
- Verdict: corpus is large enough that graph structure adds value.

## Summary
- 1611 nodes · 4413 edges · 102 communities (85 shown, 17 thin omitted)
- Extraction: 99% EXTRACTED · 1% INFERRED · 0% AMBIGUOUS · INFERRED: 28 edges (avg confidence: 0.8)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `070236ce`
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

## God Nodes (most connected - your core abstractions)
1. `ar` - 117 edges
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
- `healthy()` --calls--> `sleep()`  [INFERRED]
  deploy/altare.mjs → src/server/telegram/api.ts
- `publicLogin()` --calls--> `sleep()`  [INFERRED]
  deploy/altare.mjs → src/server/telegram/api.ts
- `main()` --calls--> `sleep()`  [INFERRED]
  deploy/altare.mjs → src/server/telegram/api.ts
- `evaluate()` --calls--> `parseIssueText()`  [EXTRACTED]
  scripts/ai-eval-text.ts → src/ai/text/index.ts
- `Fixture` --calls--> `match()`  [EXTRACTED]
  tests/fixtures/telegram/cases.ts → src/ai/matching.ts

## Import Cycles
- None detected.

## Communities (102 total, 17 thin omitted)

### Community 0 - "Community 0"
Cohesion: 0.06
Nodes (66): media, numbers, products, sampleEnglish(), GET, defaultCompany, renderArabicPdf(), acquire() (+58 more)

### Community 1 - "Community 1"
Cohesion: 0.08
Nodes (23): For /graphify add and --watch, For /graphify query, For the commit hook and native CLAUDE.md integration, For --update and --cluster-only, /graphify, Honesty Rules, Interpreter guard for subcommands, Part A - Structural extraction for code files (+15 more)

### Community 2 - "Community 2"
Cohesion: 0.08
Nodes (25): dependencies, cloudinary, csv-parse, exceljs, @fontsource-variable/cairo, @fontsource-variable/montserrat, grammy, lucide-react (+17 more)

### Community 3 - "Community 3"
Cohesion: 0.15
Nodes (20): productPicturesForPdf(), warmPicture(), cairo, detail, draft(), englishLines(), fields(), find() (+12 more)

### Community 4 - "Community 4"
Cohesion: 0.10
Nodes (19): compilerOptions, allowJs, esModuleInterop, incremental, isolatedModules, jsx, lib, module (+11 more)

### Community 5 - "Community 5"
Cohesion: 0.22
Nodes (24): type(), applyCandidate(), button(), buttonActions, changeQuestion(), close(), handle(), questionId() (+16 more)

### Community 6 - "Community 6"
Cohesion: 0.14
Nodes (17): Catalog, Extraction, Extractor, phrase, score, Selection, Transcriber, FakeExtractor (+9 more)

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
Cohesion: 0.19
Nodes (16): settings(), base, company, defaultSchedule, field, frequencies, reportSchedule, Schedule (+8 more)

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
Cohesion: 0.15
Nodes (20): FeedRefresh(), Dashboard(), dates(), dayLabel, driver(), number, signed, Rankings() (+12 more)

### Community 38 - "Community 38"
Cohesion: 0.40
Nodes (4): Color palette, Italian Home Furniture — Website Branding Brief, Logo and photography, Typography and layout

### Community 41 - "Community 41"
Cohesion: 0.18
Nodes (17): CatalogForm(), EditCatalogRow(), Entity, Piece, RecordFields, StateButton(), useMutation(), Picture (+9 more)

### Community 42 - "Community 42"
Cohesion: 0.17
Nodes (16): config, reportTimer(), Frequency, retryConfirmations(), authorizedCron(), cairoTime(), clock, formatter (+8 more)

### Community 43 - "Community 43"
Cohesion: 0.06
Nodes (35): API and role coverage, Coding standards for the refactor, Current architecture and data flow, Data integrity and migrations, Defensive security review, Design system and responsive rules, Improve maintainability and interaction quality, P0-01 Require verified account enrollment (+27 more)

### Community 44 - "Community 44"
Cohesion: 0.22
Nodes (17): missingProducts(), imageStore, confirmNote(), createDraft(), duplicateNote(), issueTransaction(), listNotes(), NoteConflict (+9 more)

### Community 45 - "Community 45"
Cohesion: 0.16
Nodes (16): Entry, selections, Candidate, choices(), fallbackItem(), family(), familySuffix(), fuzzy() (+8 more)

### Community 46 - "Community 46"
Cohesion: 0.07
Nodes (26): Annotation conventions, Expected issue note, Expected issue note, Expected issue note, Expected issue note, Expected issue note, Expected issue note, Expected issue note (+18 more)

### Community 47 - "Community 47"
Cohesion: 0.08
Nodes (23): 10. Setup you must do (outside the code), 11. Testing plan, 12. Delivery phases, 13. Risks and decisions, 1. Goal and scope, 2.1 Example input (from your message), 2.2 Flow, 2.3 Sample dialogue (+15 more)

### Community 48 - "Community 48"
Cohesion: 0.07
Nodes (53): Archive(), Destination, icons, Navigation(), PendingLink(), SearchForm(), Wordmark(), WorkspaceLayout() (+45 more)

### Community 51 - "Community 51"
Cohesion: 0.20
Nodes (19): normalize(), normalizeArabic(), words(), names, parseQuantity(), quantityTokens, recoverQuantity(), tens (+11 more)

### Community 52 - "Community 52"
Cohesion: 0.12
Nodes (10): fixtureSpeech, name, owner, routes, login(), loginInput, dryRun, dummyHash (+2 more)

### Community 53 - "Community 53"
Cohesion: 0.18
Nodes (10): Decisions and scope, Design: data model and pictures, English Picture Note – Plan and Codex Prompts, Prompt E1: Templates, catalogs and data model, Prompt E2: Cloudinary and product picture management, Prompt E3: The English picture PDF renderer, Prompt E4: Arabic input to English note, Prompt E5: Hardening, performance and QA (+2 more)

### Community 54 - "Community 54"
Cohesion: 0.26
Nodes (6): customers, products, accounts, customers, audit(), snapshot()

### Community 55 - "Community 55"
Cohesion: 0.25
Nodes (7): Automated checks, Bot token, Cloudflare Workers staging, Credential handling, Live acceptance still pending, Production Compose, Telegram production QA report

### Community 56 - "Community 56"
Cohesion: 0.15
Nodes (14): pictureExtraction, EditContext, edits, pictureEdits, catalogData(), extractPicture(), groqTranscriber, HttpFailure (+6 more)

### Community 57 - "Community 57"
Cohesion: 0.10
Nodes (28): aliases, customerInput, customNoteNumber, draftTimestamp, draftUpdate, id, noteInput, noteNumber (+20 more)

### Community 58 - "Community 58"
Cohesion: 0.11
Nodes (26): directAnswer(), instructions, interpretAnswer(), askedQuestion, Candidate, editFields, Event, resolutions (+18 more)

### Community 59 - "Community 59"
Cohesion: 0.18
Nodes (10): Acceptance and verification, Current experience, Delivery sequence, Frontend structure, Italin app redesign plan, Keeper journey, Proposed information architecture, Recommendation (+2 more)

### Community 60 - "Community 60"
Cohesion: 0.27
Nodes (10): saveConfirmationJob(), sendConfirmation(), deliverOnce(), addressOf(), Mail, MailAttachment, MailResult, resend() (+2 more)

### Community 61 - "Community 61"
Cohesion: 0.06
Nodes (55): VoiceResult, name, noteNumberText, normalizeArabic(), expandSet(), MatchedLine, SetCatalogue, SetComponent (+47 more)

### Community 62 - "Community 62"
Cohesion: 0.14
Nodes (13): API response times, Bundle and assets, Database statements, Implementation and verification after approval, Implementation measurements, Measurement setup, Mobile browser measurements, Mobile Lighthouse and transfer (+5 more)

### Community 63 - "Community 63"
Cohesion: 0.33
Nodes (3): Env, worker, env

### Community 64 - "Community 64"
Cohesion: 0.06
Nodes (53): dispatch(), post(), converse(), recoverPendingUpdate(), sweepSessions(), conversation(), FakeTelegramApi, main() (+45 more)

### Community 65 - "Community 65"
Cohesion: 0.21
Nodes (8): Chart(), Days, ChartDay, ReportPlot, Bucket, Item, summarize(), daysIn()

### Community 66 - "Community 66"
Cohesion: 0.50
Nodes (3): English picture QA report, Known gaps, Verification

### Community 67 - "Community 67"
Cohesion: 0.40
Nodes (4): Configure and deploy, Register and verify, Runtime and persistence, Telegram staging on Cloudflare Workers

### Community 68 - "Community 68"
Cohesion: 0.14
Nodes (24): match(), parseNotes(), id, matchDetails, ParsedDraft, phrase, quantity, TextExtraction (+16 more)

### Community 69 - "Community 69"
Cohesion: 0.16
Nodes (18): findDuplicate(), ReportNote, DeliveryResult, Key, retryReport(), sendReport(), date, emailHtml() (+10 more)

### Community 70 - "Community 70"
Cohesion: 0.14
Nodes (9): CloudinaryStore, Config, delivery(), Info, parameters(), Preset, remote(), resource (+1 more)

### Community 72 - "Community 72"
Cohesion: 0.15
Nodes (14): ArchiveSearch(), PendingIndicator(), ActionButton(), InlineFeedback(), Props, ExportLink(), ar, command() (+6 more)

### Community 73 - "Community 73"
Cohesion: 0.15
Nodes (19): transcriptInput, POST, noteTemplate, POST, apiRoute(), boundedJson(), log, requests (+11 more)

### Community 74 - "Community 74"
Cohesion: 0.12
Nodes (11): draftData, Resolution, evaluate(), Fixture, Item, menon, missing, palace (+3 more)

### Community 75 - "Community 75"
Cohesion: 0.17
Nodes (16): authorizeInitialUpload(), cleanupImages(), confirmUpload(), discard(), editPictures(), fakeUpload(), pictures(), requireStore() (+8 more)

### Community 76 - "Community 76"
Cohesion: 0.17
Nodes (13): imageRoute(), aliases, importProducts(), invalid(), name, parseProducts(), suggestNames(), signUpload() (+5 more)

### Community 77 - "Community 77"
Cohesion: 0.22
Nodes (8): Artwork, English picture issue note, Final block and footer, Pictures, Sources and units, Table geometry, Type and fixed elements, Verification

### Community 78 - "Community 78"
Cohesion: 0.22
Nodes (15): render, renderImageWithChromium(), fixtures, clean(), customerName(), formatPreview(), renderPreviewPng(), isolate() (+7 more)

### Community 79 - "Community 79"
Cohesion: 0.17
Nodes (14): settingInput, save(), saveTelegram(), testReport(), numbers, Client, keys, previewModes (+6 more)

### Community 80 - "Community 80"
Cohesion: 0.25
Nodes (12): SetBreakdown(), GET, csv(), notes(), workbook(), countIssued(), currentIssued(), loadReport() (+4 more)

### Community 81 - "Community 81"
Cohesion: 0.24
Nodes (11): GET, notePdfDisposition(), notePdfName(), getNote(), GET, PdfTarget, readPdf(), removePdfFile() (+3 more)

### Community 82 - "Community 82"
Cohesion: 0.25
Nodes (12): defaults, thresholds, fixtureEdits(), fixtureProviders(), extractEdits(), usage, loadAiContext(), processEdit() (+4 more)

### Community 84 - "Community 84"
Cohesion: 0.14
Nodes (13): altare-start.sh script, HOME, HOSTNAME, NEXT_TELEMETRY_DISABLED, NODE_ENV, PATH, PDF_RENDERER, PORT (+5 more)

### Community 85 - "Community 85"
Cohesion: 0.19
Nodes (12): Asset, cached(), cleanCache(), cleanupImageCache(), defaultSize, key(), limited(), pdfSize() (+4 more)

### Community 86 - "Community 86"
Cohesion: 0.44
Nodes (6): groqExtractor, parseVoice(), textCases, catalog, line(), voiceCases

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
Cohesion: 0.22
Nodes (10): CsvRow, imageMime, ImportProduct, matchFile(), normalizedFile(), signing, Bulk(), Preview (+2 more)

### Community 95 - "Community 95"
Cohesion: 0.33
Nodes (6): SubmitButton(), LearnedAlias, recentLearnedAliases(), GenerateForm(), TelegramPage(), WebhookForm()

### Community 96 - "Community 96"
Cohesion: 0.14
Nodes (19): build(), buildEnv, healthy(), launch(), log(), main(), parseRevision(), production (+11 more)

### Community 97 - "Community 97"
Cohesion: 0.36
Nodes (8): issuedNoteById(), issuedNoteByNumber(), recentIssuedNotes(), scope(), IssuedNote, listRecent(), resend(), sendNotePdf()

### Community 98 - "Community 98"
Cohesion: 0.36
Nodes (4): allocateNumber(), nextNoteNumber(), NoteNumberTaken, NoteNumberTooLow

### Community 100 - "Community 100"
Cohesion: 0.50
Nodes (4): login(), pdfRows(), preview(), berlin

## Knowledge Gaps
- **522 isolated node(s):** `altare-start.sh script`, `HOME`, `TZ`, `NEXT_TELEMETRY_DISABLED`, `PORT` (+517 more)
  These have ≤1 connection - possible missing edges or undocumented components.
- **17 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `ar` connect `Community 72` to `Community 0`, `Community 5`, `Community 6`, `Community 29`, `Community 37`, `Community 41`, `Community 42`, `Community 45`, `Community 48`, `Community 51`, `Community 52`, `Community 56`, `Community 57`, `Community 58`, `Community 60`, `Community 61`, `Community 64`, `Community 65`, `Community 68`, `Community 69`, `Community 70`, `Community 73`, `Community 74`, `Community 75`, `Community 76`, `Community 78`, `Community 79`, `Community 80`, `Community 81`, `Community 83`, `Community 86`, `Community 88`, `Community 92`, `Community 94`, `Community 95`, `Community 97`, `Community 100`?**
  _High betweenness centrality (0.098) - this node is a cross-community bridge._
- **Why does `CloudinaryStore` connect `Community 70` to `Community 44`, `Community 85`, `Community 76`?**
  _High betweenness centrality (0.009) - this node is a cross-community bridge._
- **What connects `altare-start.sh script`, `HOME`, `TZ` to the rest of the system?**
  _522 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `Community 0` be split into smaller, more focused modules?**
  _Cohesion score 0.06183310533515732 - nodes in this community are weakly interconnected._
- **Should `Community 1` be split into smaller, more focused modules?**
  _Cohesion score 0.08333333333333333 - nodes in this community are weakly interconnected._
- **Should `Community 2` be split into smaller, more focused modules?**
  _Cohesion score 0.08 - nodes in this community are weakly interconnected._
- **Should `Community 3` be split into smaller, more focused modules?**
  _Cohesion score 0.14624505928853754 - nodes in this community are weakly interconnected._