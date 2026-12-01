# Graph Report - issue-note-creator  (2026-12-01)

## Corpus Check
- 268 files · ~220,690 words
- Verdict: corpus is large enough that graph structure adds value.

## Summary
- 1145 nodes · 2936 edges · 76 communities (62 shown, 14 thin omitted)
- Extraction: 99% EXTRACTED · 1% INFERRED · 0% AMBIGUOUS · INFERRED: 15 edges (avg confidence: 0.8)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `62d23fa5`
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

## God Nodes (most connected - your core abstractions)
1. `ar` - 88 edges
2. `authorize()` - 42 edges
3. `guard()` - 36 edges
4. `allowed()` - 25 edges
5. `currentUser()` - 22 edges
6. `scripts` - 21 edges
7. `apply()` - 21 edges
8. `match()` - 18 edges
9. `handle()` - 17 edges
10. `PendingLink()` - 16 edges

## Surprising Connections (you probably didn't know these)
- `Fixture` --calls--> `match()`  [EXTRACTED]
  tests/fixtures/telegram/cases.ts → src/ai/matching.ts
- `deliverOnce()` --calls--> `send()`  [INFERRED]
  src/server/reports/delivery.ts → tests/unit/telegram.test.ts
- `code()` --calls--> `generateLink()`  [EXTRACTED]
  tests/unit/telegram.test.ts → src/server/telegram/accounts.ts
- `evaluate()` --calls--> `parseIssueText()`  [EXTRACTED]
  scripts/ai-eval-text.ts → src/ai/text/index.ts
- `main()` --calls--> `telegramClient()`  [EXTRACTED]
  scripts/telegram.ts → src/server/telegram/api.ts

## Import Cycles
- None detected.

## Communities (76 total, 14 thin omitted)

### Community 0 - "Community 0"
Cohesion: 0.06
Nodes (48): render, GET, acquire(), chromiumHealthy(), closeChromium(), deadline(), getBrowser(), renderImageWithChromium() (+40 more)

### Community 1 - "Community 1"
Cohesion: 0.08
Nodes (23): For /graphify add and --watch, For /graphify query, For the commit hook and native CLAUDE.md integration, For --update and --cluster-only, /graphify, Honesty Rules, Interpreter guard for subcommands, Part A - Structural extraction for code files (+15 more)

### Community 2 - "Community 2"
Cohesion: 0.10
Nodes (20): dependencies, exceljs, @fontsource-variable/cairo, grammy, next, @node-rs/argon2, nodemailer, pdf-lib (+12 more)

### Community 3 - "Community 3"
Cohesion: 0.10
Nodes (25): Catalog, Entry, Extractor, FakeExtractor, parseNotes(), evaluate(), Fixture, fixtures (+17 more)

### Community 4 - "Community 4"
Cohesion: 0.10
Nodes (19): compilerOptions, allowJs, esModuleInterop, incremental, isolatedModules, jsx, lib, module (+11 more)

### Community 5 - "Community 5"
Cohesion: 0.13
Nodes (21): SubmitButton(), name, owner, audit(), snapshot(), Actor, generateLink(), revokeLink() (+13 more)

### Community 6 - "Community 6"
Cohesion: 0.14
Nodes (18): VoiceResult, OfflineRecorder(), useOnline(), deleteDraft(), EditorDraft, enqueue(), listDrafts(), putDraft() (+10 more)

### Community 7 - "Community 7"
Cohesion: 0.20
Nodes (9): AI voice matching design, Architecture and tech stack, Core features: creating a note, Delivery phases, risks and decisions, features for more automation and ease, Overview, Owner features: reports and dashboard, Roles and permissions (+1 more)

### Community 8 - "Community 8"
Cohesion: 0.10
Nodes (21): scripts, ai:eval, ai:eval:text, build, db:migrate-pdfs, db:seed, dev, format (+13 more)

### Community 9 - "Community 9"
Cohesion: 0.20
Nodes (9): Deploy for free, Offline drafts and sharing, Prerequisites, Production deployment, Run checks, Run locally, Run locally against Neon, Voice drafts (+1 more)

### Community 10 - "Community 10"
Cohesion: 0.22
Nodes (8): graphify reference: extra exports and benchmark, Step 6b - Wiki (only if --wiki flag), Step 7 - Neo4j export (only if --neo4j or --neo4j-push flag), Step 7a - FalkorDB export (only if --falkordb or --falkordb-push flag), Step 7b - SVG export (only if --svg flag), Step 7c - GraphML export (only if --graphml flag), Step 7d - MCP server (only if --mcp flag), Step 8 - Token reduction benchmark (only if total_words > 5000)

### Community 11 - "Community 11"
Cohesion: 0.20
Nodes (9): Coding rules, Definition of Done, Folder layout, graphify, Interface, Local development, Production, Repository guide (+1 more)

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
Cohesion: 0.29
Nodes (6): إنشاء إذن صرف, استخدام بوت تيليجرام, التأكيد والمشاركة, دليل أمين المخزن, عند انقطاع الإنترنت, مراجعة البنود

### Community 29 - "Community 29"
Cohesion: 0.13
Nodes (20): cairo, confirmNote(), createDraft(), detail, draft(), duplicateNote(), fields(), issue() (+12 more)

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
Cohesion: 0.20
Nodes (9): Back up and restore, Configure and start, Deploy on Ubuntu with Docker Compose, Install Docker, Link or revoke a keeper, Rotate the bot token, Telegram, Troubleshoot (+1 more)

### Community 37 - "Community 37"
Cohesion: 0.10
Nodes (25): name, noteNumberText, normalizeArabic(), canColorRemark(), Editor(), noteFields(), previewDate, Product (+17 more)

### Community 38 - "Community 38"
Cohesion: 0.40
Nodes (4): Color palette, Italian Home Furniture — Website Branding Brief, Logo and photography, Typography and layout

### Community 42 - "Community 42"
Cohesion: 0.15
Nodes (21): Chart(), FeedRefresh(), columns, format, labels, QualityPage(), Bucket, Item (+13 more)

### Community 43 - "Community 43"
Cohesion: 0.06
Nodes (35): API and role coverage, Coding standards for the refactor, Current architecture and data flow, Data integrity and migrations, Defensive security review, Design system and responsive rules, Improve maintainability and interaction quality, P0-01 Require verified account enrollment (+27 more)

### Community 44 - "Community 44"
Cohesion: 0.14
Nodes (20): converse(), boundedJson(), boundedBlob(), botEnabled(), redeem(), listRecent(), handleUpdate(), allowedUpdates (+12 more)

### Community 45 - "Community 45"
Cohesion: 0.28
Nodes (13): Archive(), PendingLink(), SearchForm(), Dashboard(), NotePage(), archiveStatus(), listNotes(), noteCatalog() (+5 more)

### Community 46 - "Community 46"
Cohesion: 0.07
Nodes (26): Annotation conventions, Expected issue note, Expected issue note, Expected issue note, Expected issue note, Expected issue note, Expected issue note, Expected issue note (+18 more)

### Community 47 - "Community 47"
Cohesion: 0.08
Nodes (23): 10. Setup you must do (outside the code), 11. Testing plan, 12. Delivery phases, 13. Risks and decisions, 1. Goal and scope, 2.1 Example input (from your message), 2.2 Flow, 2.3 Sample dialogue (+15 more)

### Community 48 - "Community 48"
Cohesion: 0.31
Nodes (5): appUrl(), isLoopbackOrigin(), requestOrigin(), config, proxy()

### Community 51 - "Community 51"
Cohesion: 0.13
Nodes (12): Home(), Navigation(), Wordmark(), WorkspaceLayout(), username, identify(), sessionCookie, signIn() (+4 more)

### Community 52 - "Community 52"
Cohesion: 0.21
Nodes (12): recentNotes(), Catalog(), changeCatalog(), listCatalog(), listUsers(), Action, authorize(), Denied (+4 more)

### Community 53 - "Community 53"
Cohesion: 0.14
Nodes (22): findDuplicate(), GET, Frequency, DeliveryResult, Key, date, emailHtml(), emailSubject() (+14 more)

### Community 54 - "Community 54"
Cohesion: 0.26
Nodes (10): retryConfirmations(), sendConfirmation(), deliverOnce(), addressOf(), Mail, MailAttachment, MailResult, resend() (+2 more)

### Community 55 - "Community 55"
Cohesion: 0.33
Nodes (5): Automated checks, Bot token, Live acceptance still pending, Production Compose, Telegram production QA report

### Community 56 - "Community 56"
Cohesion: 0.18
Nodes (14): defaults, phrase, score, thresholds, Transcriber, FakeTranscriber, fixtureEdits(), fixtureProviders() (+6 more)

### Community 57 - "Community 57"
Cohesion: 0.18
Nodes (23): match(), normalize(), normalizeArabic(), words(), parseVoice(), verifyLine(), names, parseQuantity() (+15 more)

### Community 58 - "Community 58"
Cohesion: 0.07
Nodes (67): post(), responseSchema(), structured(), directAnswer(), instructions, interpretAnswer(), applyCandidate(), button() (+59 more)

### Community 59 - "Community 59"
Cohesion: 0.17
Nodes (14): dispatch(), post(), draftData, sweepSessions(), conversation(), main(), telegramApi, acceptUpdate() (+6 more)

### Community 60 - "Community 60"
Cohesion: 0.12
Nodes (19): Extraction, transcriptInput, EditContext, edits, groqExtractor, groqTranscriber, HttpFailure, instructions (+11 more)

### Community 61 - "Community 61"
Cohesion: 0.24
Nodes (11): GET, notePdfDisposition(), notePdfName(), getNote(), GET, hasPdf(), readPdf(), removePdfFile() (+3 more)

### Community 62 - "Community 62"
Cohesion: 0.14
Nodes (13): CatalogForm(), Entity, RecordFields, StateButton(), useMutation(), PendingIndicator(), ar, NewProduct() (+5 more)

### Community 63 - "Community 63"
Cohesion: 0.33
Nodes (3): Env, worker, env

### Community 64 - "Community 64"
Cohesion: 0.53
Nodes (3): metadata, RootLayout(), RegisterWorker()

### Community 65 - "Community 65"
Cohesion: 0.15
Nodes (17): aliases, customerInput, draftTimestamp, id, noteInput, noteNumber, optionalText, pin (+9 more)

### Community 66 - "Community 66"
Cohesion: 0.14
Nodes (11): fixtureSpeech, loginInput, accounts, customers, products, dryRun, digest(), dummyHash (+3 more)

### Community 67 - "Community 67"
Cohesion: 0.40
Nodes (4): Configure and deploy, Register and verify, Runtime and persistence, Telegram staging on Cloudflare Workers

### Community 68 - "Community 68"
Cohesion: 0.18
Nodes (6): FakeTelegramApi, Keyboard, retryable(), retryAfter(), sleep(), withTelegramRetry()

### Community 69 - "Community 69"
Cohesion: 0.17
Nodes (14): settingInput, saveTelegram(), testReport(), numbers, TelegramSettingsForm(), Client, keys, previewModes (+6 more)

### Community 70 - "Community 70"
Cohesion: 0.40
Nodes (8): register(), telegramClient(), redact(), registerTelegramWebhook(), telegramConfigured(), telegramHealth(), telegramWebhookInfo(), calls

### Community 72 - "Community 72"
Cohesion: 0.16
Nodes (22): settings(), base, company, defaultCompany, defaultSchedule, field, frequencies, reportSchedule (+14 more)

### Community 73 - "Community 73"
Cohesion: 0.29
Nodes (9): find(), issuedNoteById(), issuedNoteByNumber(), recentIssuedNotes(), scope(), PdfTarget, IssuedNote, resend() (+1 more)

### Community 74 - "Community 74"
Cohesion: 0.40
Nodes (3): env, require, url

## Knowledge Gaps
- **385 isolated node(s):** `owner`, `name`, `Env`, `nextConfig`, `name` (+380 more)
  These have ≤1 connection - possible missing edges or undocumented components.
- **14 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `ar` connect `Community 62` to `Community 0`, `Community 3`, `Community 5`, `Community 6`, `Community 37`, `Community 42`, `Community 44`, `Community 45`, `Community 48`, `Community 51`, `Community 52`, `Community 53`, `Community 54`, `Community 57`, `Community 58`, `Community 59`, `Community 60`, `Community 61`, `Community 64`, `Community 65`, `Community 66`, `Community 69`, `Community 72`, `Community 73`, `Community 75`?**
  _High betweenness centrality (0.107) - this node is a cross-community bridge._
- **Why does `guard()` connect `Community 45` to `Community 69`, `Community 5`, `Community 72`, `Community 42`, `Community 51`, `Community 52`, `Community 62`?**
  _High betweenness centrality (0.009) - this node is a cross-community bridge._
- **Why does `FakeTranscriber` connect `Community 56` to `Community 57`, `Community 66`, `Community 60`?**
  _High betweenness centrality (0.008) - this node is a cross-community bridge._
- **What connects `owner`, `name`, `Env` to the rest of the system?**
  _385 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `Community 0` be split into smaller, more focused modules?**
  _Cohesion score 0.06153846153846154 - nodes in this community are weakly interconnected._
- **Should `Community 1` be split into smaller, more focused modules?**
  _Cohesion score 0.08333333333333333 - nodes in this community are weakly interconnected._
- **Should `Community 2` be split into smaller, more focused modules?**
  _Cohesion score 0.1 - nodes in this community are weakly interconnected._