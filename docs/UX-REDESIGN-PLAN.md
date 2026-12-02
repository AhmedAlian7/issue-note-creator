# Italin app redesign plan

An Arabic-first warehouse operations app for issuing, finding, and managing notes.

## Recommendation

Rebuild the way users move through the app around three jobs. Keepers issue and recover notes. Admins maintain the catalog and Telegram access. Owners monitor dispatches and manage reports and access. Give each role an appropriate starting screen and connect all note inputs to one review and issue flow.

Keep the Next.js backend and existing business services in place while restructuring the frontend. A visual refresh would leave the duplicated entry points and review stages in place. A full-stack rewrite would put note numbering, PDF history, offline recovery, and Telegram integrations into the same release as the interface changes. Deliver the redesign in end-to-end slices with one stable set of routes and service contracts.

## Current experience

| Area                  | What the source shows                                                                                                                                                                                           | Redesign implication                                                                                                                 |
| --------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------ |
| Navigation            | Sign-in always redirects to `/workspace`. The shell builds one flat list of links, the mobile top bar puts the full list behind a menu, and active matching checks exact URLs.                                  | Give each role a default destination. Group related screens and keep a parent destination highlighted on detail and nested routes.   |
| Intake                | `/workspace` embeds voice capture alongside a manual note link, shortcuts, recent notes, and duplication. `/voice` also hosts the capture and review flow. Saved and manual drafts enter through `/notes/[id]`. | Give the keeper one clear place to start and equal access to the same draft format from voice, pasted text, manual entry, or resume. |
| Review                | `VoiceFlow` and `Editor` coordinate capture, matching, draft recovery, and note review. `Editor` renders an editable list and a preview table before an additional review state.                                | Make the editable note the main view. Show unresolved matches ahead of verified lines and keep the final issue action explicit.      |
| Recovery and sharing  | The queue is surfaced through the voice flow. Offline capture uses a generic shell. Issued-note actions depend on PDF availability and device sharing support.                                                  | Give pending work a stable location and make waiting, retry, ready for review, and PDF recovery states visible.                      |
| Archive and reporting | Archive rows pack number, customer, date, version, and source into text. The owner dashboard uses several action strips and puts the activity feed beneath charts.                                              | Give archive search an obvious entry point. Put recent dispatch activity first on the owner's home and make trends a distinct view.  |
| Administration        | Products, customers, users, bot operations, bot quality, and mixed settings are reached from the same top-level navigation.                                                                                     | Group catalog, integrations, and administration by task. Use route and action permissions to determine which entries each role sees. |

The baseline comes from Graphify, source inspection, and the repository documentation. Capture authenticated mobile and desktop baselines before implementation and use seeded fixtures for review. Treat the workflow findings above as source observations until the walkthroughs confirm them. [Product requirements](PLAN.md) · [Keeper guide](KEEPER-GUIDE.md)

## Proposed information architecture

| Role   | Landing screen                                                                                        | Primary destinations                               | Contextual actions                                                                                          |
| ------ | ----------------------------------------------------------------------------------------------------- | -------------------------------------------------- | ----------------------------------------------------------------------------------------------------------- |
| Keeper | **إذن صرف جديد** at `/workspace`, with a prominent microphone, **كتابة نص الإذن**, and **إدخال يدوي** | New note, pending drafts, archive                  | Customer shortcuts, duplicate latest, add missing product in the picker, resume draft, share PDF            |
| Admin  | **الكتالوج**, starting at an existing catalog route                                                   | Catalog, archive, integrations                     | Product and customer editing, Telegram account linking and revocation, note actions permitted by the server |
| Owner  | **متابعة الصرف** at `/dashboard`, showing recent activity, issued count, and direct links to notes    | Overview and reports, archive, catalog, management | New note, exports, report scheduling, users, Telegram links and quality                                     |

- Use a grouped right-hand sidebar on desktop and retain the signed-in top-bar menu on mobile. Put the keeper's pending queue and archive within direct reach on the landing screen. In the editor, keep the top bar compact and reserve a mobile action area for review or issue.
- Keep existing URLs, identifiers, and query parameters during the move. Plan `/voice` as a direct voice-entry shortcut into the new experience. Retain `/notes/new`, `/notes/[id]`, `/archive`, `/dashboard`, and the current admin and settings URLs. Keep report links, Telegram-related entry points, bookmarked URLs, and the PWA start route working.
- Build a destination-to-permission map against page guards, server actions, and API checks before changing navigation. Current code gates `/admin/users` with `user.screen` and `/settings` with `telegram.manage`, while the product plan describes different responsibilities for admin and owner. Review those discrepancies as a product decision. Ship the redesign using current server grants and add role regressions around each sensitive action.

## Keeper journey

```text
Record voice / Paste text / Enter manually / Resume or duplicate
                              |
                              v
                    Editable note draft
                  Customer, items, remarks
               Resolve flagged items in place
                              |
                              v
                    Confirm issue details
                              |
                              v
                   Issued note and its PDF
                    Share · Download · Print
```

1. **Start and recover.** Give tap-to-record the largest control. Keep pause, resume, and finish visible while recording. Explain microphone denial with an immediate text or manual fallback. Show the pending queue with a count and distinguish on-device drafts from saved server drafts. Defer customer shortcuts and duplication below the main action.
2. **Edit and resolve.** Lead with customer and line items. Show each flagged line with the spoken phrase, a short status label, alternatives, search, and permission-gated product creation. Keep quantity and unit legible at a glance, including Arabic decimals and fractions. Keep remarks, red remarks, delete/undo, and voice corrections available in context. Use one editing surface with the same order of fields from every intake path.
3. **Review and issue.** Show a compact printable summary at the explicit review step. Surface the first blocking field with a way to reach it. Put the custom-number override and warning in progressive disclosure. Preserve amendment reasons, note version history, stale-draft handling, and one server-authorized issuance per action. If a request is interrupted, retain the draft identity and resolve the server outcome before offering another attempt.
4. **Share and retrieve.** Put note number, customer, and PDF status above the preview. Make native sharing primary where supported, with download and print readily available. Offer retry when preview loading fails. If the stored PDF is missing, show the issued note number and a route to support so the keeper can report the missing file. Use archive search by number or customer, with date, product, and status in a filter disclosure. Preserve filter parameters and return context when opening a note.
5. **Work through connectivity changes.** Keep recording and text recovery in the generic offline shell. Show explicit saved-on-device, waiting, syncing, ready, and retry states. Recover only for the matching signed-in keeper. Issuance, numbering, and PDF generation require the server.

### Review layout

On mobile, the reading order is customer, items that need attention, verified items, then additional controls. A bottom action area respects the safe area and leaves focused fields visible when the keyboard opens. On wide screens, start-align the same blocks with a narrow context column for customer and progress. Keep the editable lines as the dominant surface and use the same reading and keyboard order across breakpoints.

## Visual direction and design system

- Use the Italin wordmark and self-hosted Cairo. Use 16px as the default UI text size, medium-weight labels, larger note numbers with tabular digits, and bidi isolation for names, note IDs, dates, and mixed Arabic/English product names.
- Start from six existing values in `globals.css`. Paper `#F8F7F5`, surface `#FFFFFF`, ink `#171717`, graphite action `#242424`, stone `#EFEEEB`, and muted text `#5D5B57`. Define separate semantic tokens for focus, warning, error, success, and sync states. Pair states with Arabic text and verify every foreground/background combination.
- Draw visual structure from the actual issue note. Use aligned line numbers, strong quantity columns, and ruled rows on desktop, then reorganize those same fields into stacked rows on phones. Use shared horizontal gutters and a shallow hierarchy. Give the owner dashboard greater density while keeping the same typography, controls, and status language.
- Use real note content and the issued PDF as the visual anchors. Apply short motion to recording state, line resolution, and issuance, with a stable reduced-motion equivalent. Use concise Arabic labels and recovery copy from `src/lib/i18n.ts`.

Frontend Design informed the typography and document structure. UI UX Pro Max returned an RTL-compatible flat, minimal direction and partially RTL-compatible inventory and analytics patterns. Validate icons, bidi, chart axes, and interaction order individually. Taste Skill informed shared alignment, one dominant action per task screen, real product UI, and screenshot review. Use those principles in the signed-in workflows with layouts sized to the task and its data.

## Frontend structure

| Layer         | Proposed responsibility                                                                                                                                                                                                                                                                                          |
| ------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Route shell   | Consolidate the signed-in page layouts behind one App Router route group and keep navigation under `src/app/brand/`. Use a server-rendered shell with role-aware navigation. Keep login, API handlers, and the generic offline route outside that shell.                                                         |
| Presentation  | Extract shared page headers, form and status components, list rows, pending feedback, and action areas from repeated screens. Move visual decisions into existing CSS tokens and scoped components as each screen migrates.                                                                                      |
| Note workflow | Reuse the editor data shape, speech matching, draft queue, command client, and PDF preview. Split the editor by responsibility into customer, line editing and picker, issue review, and action controls. Keep one draft owner per session and keep recorder and queue lifecycles stable through layout changes. |
| Services      | Keep authorization at each page/action/API boundary and keep `src/server/` responsible for business rules. Preserve number allocation, versioning, PDF storage, Telegram sources, report exports, and queue scoping through the frontend migration.                                                              |

## Delivery sequence

| Phase                     | Deliverable and acceptance                                                                                                                                                                                                                                                                                               |
| ------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 1. Baseline and prototype | Capture keeper, admin, and owner flows at mobile and desktop widths. Time a routine note using seeded data. Make an Arabic RTL prototype covering capture, a flagged item, final review, and issued PDF, plus owner home and admin navigation. Walk through it with a keeper and an owner before migrating every screen. |
| 2. Shell and sign-in      | Implement shared tokens, signed-in shell, role-based entry, active navigation, and loading feedback. Check all existing routes and mobile menu behavior against each role.                                                                                                                                               |
| 3. Note lifecycle         | Deliver intake, edit, issue, PDF actions, and recovery as one tested slice. Exercise microphone denial, ambiguous and missing matches, local drafts, reconnect and account switching, fractional quantity, versioning, and interrupted confirmation.                                                                     |
| 4. Archive and management | Migrate archive, issued-note detail, catalogs, users, Telegram, and settings to the shared system. Verify filters, historical notes, permission boundaries, and deep links.                                                                                                                                              |
| 5. Reporting and rollout  | Reorganize owner activity, reporting filters and exports. Validate data, RTL chart labels, and their table equivalents. Update the Arabic keeper guide and run a limited keeper and owner pilot in staging before release. Commit each implementation slice separately on `codex/app-ux-redesign`.                       |

## Acceptance and verification

- Time the product plan's under-60-second target from opening the signed-in app to a share-ready PDF for a routine voice note. Record tap count and time separately for a flagged item, an offline draft, and a manual note to compare the prototype and implementation against the baseline.
- Check at 320, 390, 768, 1024, and 1440 CSS pixels. Verify 48 × 48 pixel touch targets, text contrast of at least 4.5:1 for normal text, visible keyboard focus, status announcements, no horizontal page overflow, safe-area behavior, and reduced motion. Include long Arabic names, English codes, fractions, and long notes. Check actual Android and iOS devices for capture, the keyboard, and the native share sheet.
- Exercise keeper, admin, and owner routes directly, including no-session redirects. Test editor retries, draft continuity, archive date and product filters, links from reports, historical PDF access, Telegram linking and archive attribution, and that the service worker caches only the generic shell and allowed assets.
- Run `pnpm lint`, `pnpm typecheck`, `pnpm test`, `pnpm build`, and Playwright with both mobile and `E2E_DESKTOP=1` profiles against isolated PostgreSQL. Use the existing voice-review screenshots and axe checks as a starting point. Verify the approved PDF template with the existing PDF comparison tooling.
- Stage against realistic fixtures. If rollout needs to be reversed, redeploy the prior app build. Verify the previous and new offline shell caches through an upgrade and rollback, plus queued drafts created before the migration.
