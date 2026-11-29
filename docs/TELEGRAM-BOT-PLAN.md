# Telegram Bot for the Warehouse Keeper – Plan

Feature plan for a Telegram bot that lets the warehouse keeper create issue notes by sending **plain text**, integrated with the existing Warehouse Issue Notes web app (same database, same product list, same numbering, same PDF).

Date: 2026-11-29

---

## 1. Goal and scope

**Goal:** the keeper writes the released items as a normal text message in Telegram. The bot understands it, asks only for what is missing, shows a clean preview table, lets him fix anything, and after confirmation sends the finished PDF in the chat.

**In scope**
- Text messages only (Egyptian Arabic, free-form, spelling variations).
- Missing-information questions before any confirmation.
- Text preview table, edit by buttons or by plain text, confirm, cancel.
- PDF delivery in the chat, identical to the web app PDF.
- Linking a Telegram account to an existing app user.
- Admin screen to manage linked accounts.

**Out of scope (for now)**
- Voice messages (the bot politely says "text only"; can be added later by reusing the web voice pipeline).
- Sending the PDF to the buyer automatically (the keeper forwards it manually, as decided for the web app; WhatsApp Business API stays a later integration).
- Stock tracking (not wanted).

**Principle:** the bot is only a new *channel*. All business logic (matching, numbering, PDF, audit) stays in the existing services, so the web app and the bot can never disagree.

---

## 2. The conversation from the keeper's side

### 2.1 Example input (from your message)

```
اذن مينون 2 ثلاثيه قشره
2ثنائيه قشره
4 ثلاثيه سدني
2 ثنائيه سيدني
7 كرسي طوكيو
```

What the bot must understand from it:
- `اذن مينون` → issue note for customer **MENON** (the word "اذن" is the trigger, not part of the name).
- Quantity can come **before** the product, with or without a space (`2ثنائيه`).
- Spelling variants map to the database product: `ثلاثيه` = `ثلاثية`, `سدني` = `سيدني`, `قشره` = `قشرة`.
- One line = one item. Lines may also be separated by commas or "و".

### 2.2 Flow

1. Keeper sends the text.
2. Bot parses it and checks completeness.
3. **If something is missing or uncertain**, the bot asks (all questions in one message when possible, with buttons).
4. When everything is complete, the bot sends a **preview table** with three buttons: Confirm, Edit, Cancel.
5. Keeper can edit by button or by writing a correction in plain text; the bot re-sends the updated table.
6. On Confirm the bot creates the note (number and date automatic) and sends the **PDF file**.

### 2.3 Sample dialogue

> **Keeper:** the 5-line message above
>
> **Bot:** وجدت العميل: شركة MENON ✅
> بس محتاج أتأكد من حاجتين:
> 1) "ثلاثية قشرة" – قصدك:
> `[ ثلاثية قشرة ]` `[ ثلاثية قشرة جلد ]` `[ منتج جديد ]`
> 2) "كرسي طوكيو" مش موجود في المنتجات.
> `[ ➕ إضافة كمنتج جديد ]` `[ اختيار منتج آخر ]`
>
> **Keeper:** taps the buttons
>
> **Bot:** (preview)
> ```
> 📋 إذن صرف مخزن – مراجعة
> العميل: شركة MENON
> التاريخ: 29/11/2026
> ──────────────
> 01 | ثلاثية قشرة   | 2
> 02 | ثنائية قشرة   | 2
> 03 | ثلاثية سيدني  | 4
> 04 | ثنائية سيدني  | 2
> 05 | كرسي طوكيو   | 7
> ──────────────
> الإجمالي: 17 قطعة
> ```
> `[ ✅ تأكيد ]` `[ ✏️ تعديل ]` `[ ❌ إلغاء ]`
>
> **Keeper:** "خلي كرسي طوكيو 8 وضيف ملاحظة فندق الكارما"
>
> **Bot:** (updated preview) … `[ ✅ تأكيد ]`
>
> **Keeper:** taps Confirm
>
> **Bot:** 📄 إذن رقم 973 – شركة MENON (PDF attached)

The product names above are examples; the real names come from your products table.

---

## 3. What the bot asks about (missing-information rules)

The bot only asks when it cannot decide safely. It never asks for something it can infer.

| Situation | What the bot does |
| --- | --- |
| No customer found in the message | Asks "لمين الإذن؟" with the most recent customers as buttons |
| Customer name is close to several customers | Shows the top candidates as buttons |
| Customer not in the database | Says it does not exist; buttons: choose another, or ask the admin (no customer is created by the keeper) |
| Product matches exactly one product | Accepts silently |
| Product matches several (uncertain) | Shows top 3 candidates as buttons + "منتج جديد" |
| Product matches nothing | Says it does not exist; button **Add as new product** (name pre-filled, flagged needs review like the web app) or choose another |
| Quantity missing | Asks "كام العدد؟" for that line |
| Quantity is zero, negative or very large (above a configurable threshold) | Asks to confirm the number |
| Destination or remarks (for example a hotel name) | Optional; captured automatically if written, never asked for |
| Message contains several notes (several "اذن" words) | Asks whether to split into separate notes |
| Same content as a note confirmed in the last 10 minutes | Warns about a possible duplicate before confirming |

**Asking style**
- One message with numbered questions, not one question per message.
- Every question has buttons and also accepts a typed answer ("الأولى ثلاثية قشرة جلد، والتانية ضيفه").
- A typed answer is interpreted by the AI in *answer mode* with the current draft as context.

---

## 4. Making it smart and fixable

### 4.1 Understanding the text
- Two-step pipeline, same idea as the web voice pipeline but starting from text:
  1. **Normalization:** unify Arabic letters (alef, yaa, taa marbuta, haa variants), remove diacritics and tatweel, convert Arabic-Indic digits to normal digits, split `2ثنائيه` into number and word.
  2. **LLM extraction** with structured JSON output (validated with zod): customer, lines (spoken text, product id or null, quantity, remarks, isDestination, confidence). The full customer and product lists (about 5 and 20–30 entries) go into every request, and the model may only choose ids from them.
- **Server-side verification:** reject ids not in the list; recompute a match score with fuzzy matching against names and aliases; classify each line GREEN, YELLOW or RED using the same thresholds as the web app.
- **Deterministic fallback parser** for simple lines (number + words) if the AI call fails or times out, so the bot still works during an AI outage.
- Egyptian number words and digits both supported.

### 4.2 Editing
Two ways, both always available on the preview:
- **Buttons:** Confirm, Edit, Cancel; per-line actions (change quantity, change product, delete) via an "Edit" menu.
- **Plain text corrections**, parsed by the AI into operations (set quantity, remove line, add line, change product, change customer, set remarks):
  - "خلي كرسي طوكيو 8"
  - "شيل السطر التالت"
  - "ضيف 2 فوتيه سيدني"
  - "العميل ريجنسي مش مينون"
- After every edit the bot re-sends the full preview and highlights what changed.
- **Undo** last change.
- If the keeper **edits his original Telegram message**, the bot re-parses that draft (Telegram sends an edited-message update).

### 4.3 Learning
- When the keeper picks a candidate instead of the first guess, the bot saves his spoken phrase as an **alias** for that product (same alias table as the web app), so the same mistake is not asked twice.
- Frequently used customers are offered first.

### 4.4 Safety nets
- Nothing is created before an explicit Confirm tap.
- Draft expires after 30 minutes of inactivity (the keeper gets a short reminder first); `/new` and `/cancel` always work.
- If a new message looks like a new note while a draft is open, the bot asks: continue the old draft or start a new one?
- Confirm is **idempotent**: double taps or Telegram retries can never create two notes (one number per draft version).

---

## 5. Commands and buttons

| Command | Action |
| --- | --- |
| `/start` | Welcome; if the code is valid, links the account |
| `/new` | Start a new note (discards open draft after confirmation) |
| `/cancel` | Cancel current draft |
| `/last` | Show the last 5 notes of this keeper with a button to resend each PDF |
| `/resend 973` | Resend the PDF of note 973 (only notes this user may see) |
| `/help` | Short Arabic usage guide with the example message |

Inline buttons use short callback ids (Telegram limits callback data to 64 bytes); the full context lives in the draft stored in the database.

---

## 6. Preview table format

Telegram has no real tables and monospace blocks mix badly with right-to-left text, so the preview is a **structured list with fixed columns separated by `|`**, with right-to-left marks added so the lines align correctly on phones.

Rules:
- Header: title, customer, date (date shown is today in Africa/Cairo; the final date is stamped on Confirm).
- One line per item: serial, product, quantity; remarks on a second line in the same item if present.
- Footer: total pieces.
- The preview is sent as one message, edited in place after each correction (so the chat stays short).
- Quick check task: test the format in the real Telegram app on Android and iPhone before finalizing. If alignment is poor, fall back to a numbered list with no pipes, or send a PNG of the note (rendered from the same HTML as the PDF) alongside the text.

---

## 7. Architecture and integration

```
Telegram ──webhook──▶  /api/telegram/webhook  (Next.js route)
                          │  verifies secret, stores update_id (dedupe), returns 200 fast
                          ▼
                     pg-boss job queue ──▶ Bot handler (grammY)
                          │                     │
                          │             Conversation engine (state machine)
                          ▼                     │
   Shared services (existing):  AI extractor · matcher · notes service · PDF renderer · audit
                          │
                       PostgreSQL (existing database)
```

- **Library:** grammY (TypeScript) – fits the existing stack and is easy for a coding agent to work with.
- **Webhook, not polling:** Telegram posts updates to an HTTPS URL; a secret token header is verified on every request. The route answers immediately and processes the update through the existing job queue, so Telegram never retries and duplicates a message.
- **Same services as the web app:** the bot calls the same `parse`, `match`, `confirmNote` and `renderNotePdf` functions. A `source` field on each note records `WEB` or `TELEGRAM`.
- **Conversation state in the database**, not in memory, so restarts and multiple instances are safe.
- **Sending the PDF:** `sendDocument` with a file name like `issue-note-973.pdf` and a caption with the number and customer. Files up to 50 MB are allowed, far above the size of a note.

### 7.1 State machine

```mermaid
stateDiagram-v2
    [*] --> Idle
    Idle --> Parsing: text message
    Parsing --> NeedsInfo: missing or uncertain items
    Parsing --> Review: all complete
    NeedsInfo --> NeedsInfo: answer (button or text) but still missing
    NeedsInfo --> Review: all resolved
    Review --> Review: edit (button or text)
    Review --> Confirmed: Confirm
    Review --> Cancelled: Cancel or timeout
    NeedsInfo --> Cancelled: Cancel or timeout
    Confirmed --> Idle: PDF sent
    Cancelled --> Idle
```

### 7.2 Data model additions

| Table | Key fields |
| --- | --- |
| TelegramLink | userId, telegramUserId (unique), chatId, linkedAt, active |
| TelegramLinkCode | userId, code (hashed), expiresAt, usedAt |
| TelegramSession | chatId, userId, state, draftJson, pendingQuestions, draftVersion, lastMessageId, expiresAt |
| TelegramUpdateLog | updateId (unique), receivedAt, status (for deduplication and debugging) |
| IssueNote (change) | add `source` (WEB or TELEGRAM) |

---

## 8. Account linking and security

- **Linking:** an admin or the owner opens "Telegram" in the web app, presses *Generate link* for a user, and the app shows a one-time link `t.me/<bot>?start=<code>` (valid 15 minutes). When the keeper opens it, the bot stores his Telegram id against his app user. No passwords are ever typed in Telegram.
- **Authorization:** only linked and active users can use the bot; everyone else gets a short refusal and nothing is processed. The same roles and permissions as the web app apply (a keeper can add a new product but not edit or delete products).
- **Private chats only**; groups and channels are ignored.
- **Webhook hardening:** secret token header, update id deduplication, per-user rate limit, request size limit, no sensitive data in logs.
- **Admin control:** list linked accounts, revoke access instantly, and a global switch to disable the bot.
- **Audit:** every note created from Telegram is audited with the Telegram user id.
- Bot token and webhook secret live in environment variables only.

---

## 9. Settings added to the web app (owner/admin)

- Bot enabled/disabled.
- Linked accounts: generate link, see status, revoke.
- Draft expiry minutes (default 30).
- Quantity warning threshold.
- Duplicate-warning window (default 10 minutes).
- Optional: email or message to the owner when a note is created from Telegram (reuses the existing owner notification setting).

---

## 10. Setup you must do (outside the code)

1. In Telegram, talk to **@BotFather**, create a bot, and copy the **bot token**. Choose a name and a username ending in `bot`.
2. Set the bot description and command list (`/new`, `/last`, `/resend`, `/cancel`, `/help`) in BotFather.
3. Make sure the production server has **HTTPS** with a public domain (already planned with Caddy).
4. Add to the environment: `TELEGRAM_BOT_TOKEN`, `TELEGRAM_WEBHOOK_SECRET`, `TELEGRAM_BOT_USERNAME`, `APP_BASE_URL`.
5. Register the webhook with `setWebhook` pointing at `/api/telegram/webhook` with the secret token (the code does this on deploy).

---

## 11. Testing plan

- **Parsing fixtures (no network):** at least 30 messages including your example, spelling variants (`سدني`/`سيدني`, `ثلاثيه`), numbers glued to words, Arabic-Indic digits, commas and "و" separators, missing customer, missing quantity, unknown product, destination in the text, several notes in one message.
- **Conversation simulator:** a fake Telegram client that sends updates and button presses and asserts the bot's replies and state transitions (happy path, every missing-info case, edit by text, edit by button, undo, cancel, timeout, double Confirm, edited message, duplicate update id).
- **Integration:** confirming through Telegram creates the same note, number and PDF as the web app (the PDF goes through the existing visual regression test).
- **Authorization:** unlinked user, revoked user, group chat, expired link code.
- **AI evaluation script:** runs the fixtures through the real model and reports per-line accuracy; target 95 percent or better of lines resolved without a question after the first weeks (thanks to learned aliases).
- **Real-device check:** preview format on Android and iPhone.

---

## 12. Delivery phases

| Phase | Scope | Done when |
| --- | --- | --- |
| 0. Prerequisites | BotFather bot, token, HTTPS webhook URL, environment variables | `getMe` works and webhook is registered |
| 1. Foundation | grammY, webhook route, dedupe and queue, link codes, TelegramLink and session tables, `/start`, `/help`, authorization | Keeper links his account and the bot replies |
| 2. Understanding | Text normalization, LLM extraction, matching with confidence, fallback parser, fixtures | Example message parses correctly in tests |
| 3. Missing information | Question builder, button answers, typed answers, add-new-product from the bot | All missing-info cases pass the simulator |
| 4. Review, edit, confirm | Preview table, edit by buttons and text, undo, idempotent Confirm, PDF delivery, `/last`, `/resend` | A full note is created and the PDF arrives in the chat |
| 5. Smartness and hardening | Alias learning, duplicate warning, quantity warning, multi-note split, edited messages, rate limits, admin screen, owner notification | Pilot-ready |
| 6. Pilot | The keeper uses the bot for a week while the web app remains available; review wrong guesses and add aliases | Accuracy target met, then switch fully |

---

## 13. Risks and decisions

**Risks**
- *Right-to-left alignment in Telegram:* tested on real phones, with the numbered-list and image-preview fallbacks.
- *Wrong guesses by the AI:* mandatory preview and Confirm, confidence thresholds, fuzzy verification, alias learning.
- *Telegram retries or double taps creating duplicate notes:* update id deduplication and idempotent Confirm.
- *Telegram access in the warehouse:* needs the keeper's phone to have Telegram and internet; the web app stays as the alternative.
- *Account takeover (lost phone):* admin can revoke the link instantly.

**Decisions to confirm (recommended defaults in bold)**
1. Should unknown customers be creatable from the bot? **No, only an admin can add customers.**
2. Should the bot post a copy of every PDF to a private Telegram group for the owner? **Optional later; default off.**
3. Should the keeper be allowed to cancel (void) a confirmed note from the bot? **No, only owner or admin from the web app.**
4. Language of the bot's messages: **Egyptian-flavoured simple Arabic** with the keeper's own wording where possible.
5. Add voice messages later? **Yes, by reusing the web voice pipeline after the text bot is stable.**
