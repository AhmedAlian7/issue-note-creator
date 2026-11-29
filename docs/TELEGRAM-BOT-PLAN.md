# Telegram issue notes for the warehouse keeper

The keeper types an issue note in a private Telegram chat, answers any questions, reviews a numbered text table and taps **تأكيد وإصدار**. The bot then attaches the official PDF. The website shows the same note under the keeper’s account, with its normal number, audit history and reporting. All prompts and buttons use Arabic.

## A conversation the keeper can try

| Speaker | Message |
| --- | --- |
| Keeper | اصرف لمنون ٤ كراسي نوبل وكنبة سيدني لفندق كارما |
| Bot | تقصد كنبة سيدني الثنائية ولا الثلاثية؟ ومطلوب كام كنبة؟ |
| Keeper | الثلاثية، عدد ٢ |

The bot shows the following text, using the catalog’s display names. In this example the destination applies to both lines.

```text
مسودة إذن صرف · مراجعة ١
العميل: منون
م | الصنف            | الكمية | ملاحظات
١ | كرسي نوبل        | ٤      | فندق كارما
٢ | كنبة سيدني ثلاثية | ٢      | فندق كارما
```

Buttons under the table read **تأكيد وإصدار** · **تعديل** · **إلغاء**. The keeper can also type «خلي الكراسي ٦ وشيل ملاحظة السطر التاني». The bot changes those two fields, shows the full table as مراجعة ٢ and attaches fresh buttons. Tapping **تأكيد وإصدار** on that revision issues the note. The reply contains the assigned number and the PDF attachment.

## What the bot needs to know

| Information | Ready for review when | If unclear |
| --- | --- | --- |
| Customer | One active catalog customer is identified. | Ask «الإذن لأي عميل؟» or show matching customers. |
| Items | At least one line exists and every line identifies an active product, including its variant. | Offer up to three catalog choices or a name search. If the item is genuinely new, retain the line while the keeper adds the product through the website, then refresh the choices. |
| Quantity | Every line has a supported positive whole number grounded in the keeper’s text or explicit selection. | Ask for the quantity of the named item. Preserve all other quantities. |
| Destination and remarks | Optional remarks are associated with their intended lines. | Allow empty remarks. If the keeper supplied a destination whose scope is unclear, ask which lines it covers. |
| Number and date | The website assigns both on issue. | Label every preview as a draft and show its revision. |

Accept Egyptian Arabic, Arabic or Western digits, number words, mixed English model names, lists pasted on separate lines and information spread across replies. Match against the website’s current names and aliases. A reply may resolve several fields or correct an earlier one. Keep unresolved lines visible during clarification and ask only for what is still needed. A voice note or attachment gets a short prompt to type, preserving the current draft.

## Editing and review

- Keep one open conversation per linked keeper for the first release. Resume it after an interruption. If a message looks like a separate order, ask whether to continue this draft or start another before replacing anything.
- Support adding, removing and replacing items, changing the customer, editing quantities, and setting or clearing remarks per line. Give each line a stable internal ID. Resolve «تاني سطر» against the numbered revision the keeper saw. If «غير سيدني» matches two rows, ask which row and show both.
- Make **تعديل** a guided alternative to typing. Offer field, row and catalog choices, then ask for the new value. Use this same path if the language provider times out. Revalidate after every change. Removing the last line returns the conversation to item collection.
- Render each review from the saved draft. Escape dynamic Telegram markup, repeat column headers across long messages and put the confirmation button on the last part only after all parts are delivered. Test Arabic alignment and mixed-script names on a narrow phone. Offer the authorized website amendment flow for corrections after issue.

## Integration with the website

1. **Link a keeper.** From a signed-in keeper page, issue a short-lived, single-use random token in a Telegram start link. Store its hash, bind the resulting private chat and Telegram user ID after the keeper approves the connection on the website, and allow unlinking there. Recheck the linked account’s current permissions for edits, confirmation and delivery. Keep bot credentials server-side. [Telegram deep linking](https://core.telegram.org/bots/features#deep-linking)
2. **Receive and order updates.** Add a narrow Next.js webhook for text messages and callback queries. Verify Telegram’s webhook secret header, validate supported update shapes with Zod and ignore group traffic. Persist each update under a unique bot/update ID before acknowledging it. Process updates serially per conversation, including pending edits before confirmation. Keep durable processing and retry state in PostgreSQL so restarting the app resumes work. [Telegram webhooks](https://core.telegram.org/bots/api#setwebhook)
3. **Interpret text and apply explicit edits.** Reuse the extraction, quantity recovery, aliases and matching logic in `src/ai/` and share the catalog lookup with the website. The current `verifyLine` in `src/ai/pipeline.ts` falls back to 1. Expose unresolved quantities before that fallback for chat. Validate proposed changes against the current catalog, pending question and draft revision. Keep draft transitions deterministic and keep the model away from issuance. Put bot copy in `src/lib/i18n.ts`.
4. **Persist and review a draft.** Store incomplete fields, stable line IDs, the pending question and a revision in a conversation record. Once complete, validate with `noteInput` in `src/lib/inputs.ts` and the nonempty-line rule. Use `createDraft` in `src/server/notes/index.ts` and persist its ID atomically with the conversation mapping, extending the service transaction boundary if needed. Reuse that ID for later changes via `updateDraft` with the expected timestamp. If the website edits the draft, reload it and present a fresh review before issuing.
5. **Issue exactly the reviewed version.** Bind each confirmation button to an opaque server-side reference for that keeper, chat, draft, revision and reviewed website timestamp. Only the explicit button on the current complete review may call `confirmNote` with the expected timestamp. A stale button opens the latest review. A repeated tap on an issued note retrieves its existing result. Keep the website’s numbering, Cairo date, PDF rendering, audit and report job in its existing issue transaction.
6. **Deliver the stored PDF.** Record a pending Telegram delivery keyed by the linked chat and note ID when the issue commits. Have a retryable worker check access, load the bytes with `readPdf` in `src/server/pdf-storage.ts`, use the website’s filename helper and upload with `sendDocument`. Save the returned Telegram message ID. If sending fails, retry delivery independently of issuance and offer **إعادة إرسال الملف**. A timeout after Telegram accepts an upload can duplicate the attachment, but both copies must carry the same issued number and PDF. [Telegram document uploads](https://core.telegram.org/bots/api#senddocument)

## Build order and acceptance checks

| Milestone | Deliverable | Demonstrate before moving on |
| --- | --- | --- |
| 1. Connect the accounts | Website link/unlink controls, private webhook and persistent update handling behind a feature flag. | A linked keeper can start a chat. An expired or reused token, an unlinked account, and a group message cannot access a note. A replayed update is processed once. |
| 2. Collect and clarify | Partial draft, text extraction, catalog choices and guided entry. | Run fixtures for a complete order, missing customer, missing quantity, two similar variants and a reply answering multiple questions. Only complete orders reach review. Restart midway and resume with the same pending question. |
| 3. Review and edit | Numbered Arabic text table, revision-bound actions and website draft integration. | Try each edit by text and by button, cancel a draft, edit from the website, and tap an old confirmation. Check a long table on a phone. No test issues a stale or cancelled version. |
| 4. Issue and deliver | Shared confirmation service, durable PDF delivery, resend and failure handling. | Double-tap confirm, replay the update, interrupt the worker after issue and simulate Telegram rate limiting. Verify one issued note, one number, one report job, and identical PDF bytes in Telegram’s upload and the website’s download. |
| 5. Pilot with one keeper | Register the HTTPS webhook, configure separate bot and webhook secrets, run the durable worker on the deployed host, update the Arabic keeper guide and enable the flag for the pilot account. | Have the keeper perform the sample conversation with real catalog names. Verify archive visibility, mobile readability and recovery from a failed send before enabling more accounts. |

Use mocked Telegram and language-provider responses for repeatable tests, then make one end-to-end attachment check in a private staging chat. Add Playwright security coverage for the new API handlers and run the repository’s lint, typecheck, unit, build and mobile/desktop end-to-end checks for implementation. Track unresolved matches, clarification turns and failed deliveries by stage. Use redacted IDs in logs. During the pilot, turn recurring misunderstandings into anonymized conversation fixtures so fixes can be verified against earlier examples.
