# Graph Report - issue-note-creator  (2026-11-29)

## Corpus Check
- 237 files · ~197,167 words
- Verdict: corpus is large enough that graph structure adds value.

## Summary
- 953 nodes · 2255 edges · 59 communities (46 shown, 13 thin omitted)
- Extraction: 100% EXTRACTED · 0% INFERRED · 0% AMBIGUOUS · INFERRED: 3 edges (avg confidence: 0.8)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `c1730328`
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

## God Nodes (most connected - your core abstractions)
1. `ar` - 76 edges
2. `authorize()` - 32 edges
3. `guard()` - 31 edges
4. `allowed()` - 25 edges
5. `currentUser()` - 22 edges
6. `scripts` - 19 edges
7. `PendingLink()` - 16 edges
8. `redirectToApp()` - 16 edges
9. `compilerOptions` - 16 edges
10. `match()` - 14 edges

## Surprising Connections (you probably didn't know these)
- `Fixture` --calls--> `match()`  [EXTRACTED]
  tests/fixtures/telegram/cases.ts → src/ai/matching.ts
- `deliverOnce()` --calls--> `send()`  [INFERRED]
  src/server/reports/delivery.ts → tests/unit/telegram.test.ts
- `evaluate()` --calls--> `parseIssueText()`  [EXTRACTED]
  scripts/ai-eval-text.ts → src/ai/text/index.ts
- `code()` --calls--> `generateLink()`  [EXTRACTED]
  tests/unit/telegram.test.ts → src/server/telegram/accounts.ts
- `compareNote()` --calls--> `renderNotePdf()`  [EXTRACTED]
  scripts/pdf-comparison.ts → src/pdf/render-note-pdf.ts

## Import Cycles
- None detected.

## Communities (59 total, 13 thin omitted)

### Community 0 - "Community 0"
Cohesion: 0.07
Nodes (55): NotePage(), GET, aliases, customerInput, draftTimestamp, id, noteInput, noteNumber (+47 more)

### Community 1 - "Community 1"
Cohesion: 0.08
Nodes (23): For /graphify add and --watch, For /graphify query, For the commit hook and native CLAUDE.md integration, For --update and --cluster-only, /graphify, Honesty Rules, Interpreter guard for subcommands, Part A - Structural extraction for code files (+15 more)

### Community 2 - "Community 2"
Cohesion: 0.10
Nodes (20): dependencies, exceljs, @fontsource-variable/cairo, grammy, next, @node-rs/argon2, nodemailer, pdf-lib (+12 more)

### Community 3 - "Community 3"
Cohesion: 0.10
Nodes (29): Catalog, Entry, normalizeArabic(), evaluate(), Fixture, fixtures, Item, menon (+21 more)

### Community 4 - "Community 4"
Cohesion: 0.10
Nodes (19): compilerOptions, allowJs, esModuleInterop, incremental, isolatedModules, jsx, lib, module (+11 more)

### Community 5 - "Community 5"
Cohesion: 0.14
Nodes (23): WorkspaceLayout(), POST, POST, apiRoute(), boundedJson(), log, requests, withRequestId (+15 more)

### Community 6 - "Community 6"
Cohesion: 0.11
Nodes (31): acquire(), chromiumHealthy(), closeChromium(), deadline(), getBrowser(), renderWithChromium(), waiting, withRenderSlot() (+23 more)

### Community 7 - "Community 7"
Cohesion: 0.20
Nodes (9): AI voice matching design, Architecture and tech stack, Core features: creating a note, Delivery phases, risks and decisions, features for more automation and ease, Overview, Owner features: reports and dashboard, Roles and permissions (+1 more)

### Community 8 - "Community 8"
Cohesion: 0.11
Nodes (19): scripts, ai:eval, ai:eval:text, build, db:migrate-pdfs, db:seed, dev, format (+11 more)

### Community 9 - "Community 9"
Cohesion: 0.20
Nodes (9): Deploy for free, Offline drafts and sharing, Prerequisites, Production deployment, Run checks, Run locally, Run locally against Neon, Voice drafts (+1 more)

### Community 10 - "Community 10"
Cohesion: 0.22
Nodes (8): graphify reference: extra exports and benchmark, Step 6b - Wiki (only if --wiki flag), Step 7 - Neo4j export (only if --neo4j or --neo4j-push flag), Step 7a - FalkorDB export (only if --falkordb or --falkordb-push flag), Step 7b - SVG export (only if --svg flag), Step 7c - GraphML export (only if --graphml flag), Step 7d - MCP server (only if --mcp flag), Step 8 - Token reduction benchmark (only if total_words > 5000)

### Community 11 - "Community 11"
Cohesion: 0.22
Nodes (8): Coding rules, Definition of Done, Folder layout, graphify, Interface, Local development, Production, Repository guide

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
Nodes (6): إنشاء إذن صرف, التأكيد والمشاركة, دليل أمين المخزن, ربط حساب تيليجرام, عند انقطاع الإنترنت, مراجعة البنود

### Community 29 - "Community 29"
Cohesion: 0.17
Nodes (15): loginInput, username, identify(), sessionCookie, signIn(), signOut(), Login(), redirectToApp() (+7 more)

### Community 30 - "Community 30"
Cohesion: 0.20
Nodes (5): PdfPreview(), sender, ManualShareSender, NoteSender, whatsappBusinessSender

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
Cohesion: 0.29
Nodes (6): Back up and restore, Configure and start, Deploy on Ubuntu with Docker Compose, Install Docker, Telegram, Update

### Community 37 - "Community 37"
Cohesion: 0.08
Nodes (39): VoiceResult, name, noteNumberText, normalizeArabic(), Editor(), noteFields(), previewDate, Product (+31 more)

### Community 38 - "Community 38"
Cohesion: 0.40
Nodes (4): Color palette, Italian Home Furniture — Website Branding Brief, Logo and photography, Typography and layout

### Community 42 - "Community 42"
Cohesion: 0.05
Nodes (75): Chart(), FeedRefresh(), Dashboard(), GET, base, company, defaultCompany, defaultSchedule (+67 more)

### Community 43 - "Community 43"
Cohesion: 0.06
Nodes (35): API and role coverage, Coding standards for the refactor, Current architecture and data flow, Data integrity and migrations, Defensive security review, Design system and responsive rules, Improve maintainability and interaction quality, P0-01 Require verified account enrollment (+27 more)

### Community 44 - "Community 44"
Cohesion: 0.09
Nodes (34): SubmitButton(), FakeTelegramApi, main(), botEnabled(), generateLink(), redeem(), revokeLink(), setEnabled() (+26 more)

### Community 45 - "Community 45"
Cohesion: 0.14
Nodes (9): ErrorPage(), PendingIndicator(), GET, ar, canColorRemark(), command(), Remark, RemarkFields() (+1 more)

### Community 46 - "Community 46"
Cohesion: 0.07
Nodes (26): Annotation conventions, Expected issue note, Expected issue note, Expected issue note, Expected issue note, Expected issue note, Expected issue note, Expected issue note (+18 more)

### Community 47 - "Community 47"
Cohesion: 0.08
Nodes (23): 10. Setup you must do (outside the code), 11. Testing plan, 12. Delivery phases, 13. Risks and decisions, 1. Goal and scope, 2.1 Example input (from your message), 2.2 Flow, 2.3 Sample dialogue (+15 more)

### Community 48 - "Community 48"
Cohesion: 0.14
Nodes (20): defaults, Extraction, Extractor, phrase, score, thresholds, Transcriber, transcriptInput (+12 more)

### Community 51 - "Community 51"
Cohesion: 0.15
Nodes (11): name, owner, accounts, customers, products, dryRun, audit(), snapshot() (+3 more)

### Community 52 - "Community 52"
Cohesion: 0.24
Nodes (11): Archive(), PendingLink(), NewProduct(), listNotes(), noteCatalog(), recentNotes(), NoteList(), guard() (+3 more)

### Community 53 - "Community 53"
Cohesion: 0.17
Nodes (13): extractEdits(), groqExtractor, groqTranscriber, HttpFailure, instructions, post(), ProviderQuotaExhausted, responseSchema() (+5 more)

### Community 54 - "Community 54"
Cohesion: 0.33
Nodes (10): match(), normalize(), words(), parseVoice(), verifyLine(), names, parseQuantity(), recoverQuantity() (+2 more)

### Community 55 - "Community 55"
Cohesion: 0.24
Nodes (10): CatalogForm(), Entity, RecordFields, StateButton(), useMutation(), SearchForm(), Catalog(), sections (+2 more)

### Community 57 - "Community 57"
Cohesion: 0.31
Nodes (5): metadata, RootLayout(), Home(), Wordmark(), RegisterWorker()

### Community 58 - "Community 58"
Cohesion: 0.40
Nodes (3): env, require, url

## Knowledge Gaps
- **346 isolated node(s):** `owner`, `name`, `nextConfig`, `name`, `version` (+341 more)
  These have ≤1 connection - possible missing edges or undocumented components.
- **13 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `ar` connect `Community 45` to `Community 0`, `Community 3`, `Community 5`, `Community 37`, `Community 6`, `Community 42`, `Community 44`, `Community 51`, `Community 52`, `Community 53`, `Community 54`, `Community 55`, `Community 56`, `Community 57`, `Community 29`, `Community 30`?**
  _High betweenness centrality (0.097) - this node is a cross-community bridge._
- **Why does `authorize()` connect `Community 0` to `Community 5`, `Community 42`, `Community 44`, `Community 48`, `Community 52`, `Community 55`?**
  _High betweenness centrality (0.009) - this node is a cross-community bridge._
- **Why does `guard()` connect `Community 52` to `Community 0`, `Community 5`, `Community 42`, `Community 44`, `Community 55`, `Community 29`?**
  _High betweenness centrality (0.007) - this node is a cross-community bridge._
- **What connects `owner`, `name`, `nextConfig` to the rest of the system?**
  _346 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `Community 0` be split into smaller, more focused modules?**
  _Cohesion score 0.06735159817351598 - nodes in this community are weakly interconnected._
- **Should `Community 1` be split into smaller, more focused modules?**
  _Cohesion score 0.08333333333333333 - nodes in this community are weakly interconnected._
- **Should `Community 2` be split into smaller, more focused modules?**
  _Cohesion score 0.1 - nodes in this community are weakly interconnected._