> Shared catalog update, December 2026. Both designs use the same products, sets, aliases and optional piece pictures. Use displayName for printing. Switching designs preserves selected lines. Earlier catalog separation and rematching instructions are superseded.

# English Picture Note – Plan and Codex Prompts

Dec 13, 2026 · @Ahmed

A second issue-note template (English, with product pictures from Cloudinary) added to the website, with Arabic input from the keeper; five Codex prompts to build it.

## Decisions and scope

The website will create two kinds of issue note from one shared counter: the existing Arabic note and the new English note with product pictures, and the keeper still works in Arabic.

| Topic | Decision |
| --- | --- |
| Keeper's language | Keeper speaks or types Arabic; screens are Arabic; the PDF prints English product names |
| Which template | Each customer has a default template (CARPITURE: English picture; MENON: Arabic); the keeper can switch it on the review screen |
| Numbering | One shared counter for both templates; number and date assigned by the app on confirm |
| Product lists | Separate catalogs: the Arabic note keeps its current products, the English note has its own products with English print names, Arabic spoken names and pictures |
| Pictures | Stored on Cloudinary, uploaded from the website by the admin after the feature is finished; a product holds 1 to 3 pictures, shown side by side |
| Line recipient | Optional end-customer name per line (Arabic), printed exactly as in the sample: item name, a dash, then the name on the next line |
| Rows | 7 rows per page, padded with empty rows on the last page; longer notes continue on page 2 with the header repeated and the signatures on the last page |
| PDF design | The PDF matches the Word-exported samples exactly; no design changes of any kind |
| Channels | Website only; the Telegram bot is not changed in this chapter |

**Out of scope for now:** Telegram changes, automatic WhatsApp sending, stock tracking, an Arabic version of the English PDF.

**Clean data:** nothing is imported or seeded for this feature. The English catalog starts empty, and you add the customers, products, Arabic names and pictures from the website after the build.

## Design: data model and pictures

A note gets a template; the template decides which product catalog is searched and which PDF renderer is used; pictures live on Cloudinary and are copied into the PDF at render time.

**Data model changes**

| Table | Change |
| --- | --- |
| IssueNote | add `template` (ARABIC\_STANDARD or ENGLISH\_PICTURE); existing notes become ARABIC\_STANDARD |
| Customer | add `defaultTemplate` (default ARABIC\_STANDARD); CARPITURE set to ENGLISH\_PICTURE |
| Product | add `catalog` (ARABIC\_STANDARD or ENGLISH\_PICTURE), `nameEn` (printed name, required for the English catalog), `needsPicture` flag; Arabic spoken names stay in `aliases` |
| ProductImage (new) | productId, cloudinaryPublicId, version, width, height, position (1 to 3), createdAt |
| NoteLine | add `recipientName` (optional, Arabic text); keep `remarks` |
| Setting | add the maximum picture size measured from the template |
| NoteCounter | unchanged, shared by both templates |

**How a picture gets from Cloudinary into the PDF**

1. The admin uploads pictures on the product screen; the server signs the upload, Cloudinary stores the original, and the app saves the public id and version.
2. When a note is confirmed, the renderer asks Cloudinary for a transformed copy of each picture: resized to fit the picture size measured from the sample, without padding or recoloring.
3. The server downloads each transformed copy once, caches it on disk by public id and version, and embeds it in the HTML as a data URI, so rendering never depends on the network in the middle of Chromium's work.
4. If a picture is missing or Cloudinary fails after two retries, the line prints a plain placeholder, the note still confirms, and the product shows in an admin list of products without pictures.

**Matching rules for the English catalog**

- The keeper's Arabic words are matched against each product's Arabic aliases and its English name, using the same normalization, fuzzy matching and confidence levels as today.
- The AI only sees the catalog of the note's template, so an Arabic-catalog product can never appear on an English note.
- Switching the template on a draft re-matches the lines against the other catalog; lines with no match become red.

## Steps required from you

Codex cannot do these for you; the table says when each one is needed.

| When | Your step | Details |
| --- | --- | --- |
| Before E1 | Add the reference files to the repo | reference/en-picture/WAREHOUSE\_ISSUE\_NOTE\_-\_CARPITURE.docx and ...\_CARPITURE1.docx (the two samples), and a PDF of each saved from Microsoft Word (File, Save as PDF) as the ground truth |
| Before E1 | Add the fonts | The font files used by the samples, including Hacen Tunisia, in reference/fonts; check the Latin fonts in Word under Design, Fonts |
| Before E1 | Save this plan | Export this document as Markdown to docs/EN-PICTURE-PLAN.md |
| Before E2 | Create a Cloudinary account | Free plan is enough to start. Note the cloud name, create an API key and secret in the dashboard (Settings, API Keys); do not send them in chat |
| Before E2 | Set the environment values | CLOUDINARY\_CLOUD\_NAME, CLOUDINARY\_API\_KEY, CLOUDINARY\_API\_SECRET in .env.local, and on the host's secret settings for production; optional CLOUDINARY\_FOLDER (default italian-notes/products) |
| After E2 | Add the English products and customers from the website | In the admin screen, add the customers (for example CARPITURE with the English template as default) and each product: the English print name exactly as it should appear (for example New Berlin – Right Arm Module) and the Arabic names the keeper says (the Suggest Arabic names button helps). Nothing is imported from a file |
| Before E4 | Gather the pictures | One file per picture, at least 800 px on the long side, clean background (transparent PNG or white), named like the product; add them from the admin screen once the products exist, one by one or with the bulk picture import |
| After E2 | Upload a few pictures yourself | Add 2 or 3 products with pictures in the admin screen and check them in Cloudinary's media library |
| After E3 | Compare the PDFs | Open the generated PDF next to your Word-exported sample, zoom to 200 percent, and check the logo, the table lines, the pictures, the red number and the footer |
| After E4 | Try the keeper flow on a phone | With the customer and a few products already added, create a CARPITURE note by voice and by typing, with recipient names, and a note with 8 or more lines to check the second page |
| After E5 | Pilot | Create the next real CARPITURE notes in the app next to Word for a few days, then switch fully |

## Prompt E1: Templates, catalogs and data model

This adds the template concept to the existing app without changing how the Arabic note works.

```text
Read AGENTS.md, docs/PLAN.md and docs/EN-PICTURE-PLAN.md completely, then the existing code in src/server (notes, products, customers, counter), src/pdf (the Arabic renderer and its visual tests) and src/ai. Goal: introduce a second note template, ENGLISH_PICTURE, next to the existing one, which becomes ARABIC_STANDARD. Do not change the look of the Arabic PDF; its visual tests must keep passing unchanged.

1. Prisma enums and migration: NoteTemplate (ARABIC_STANDARD, ENGLISH_PICTURE). Add IssueNote.template (default ARABIC_STANDARD), Customer.defaultTemplate (default ARABIC_STANDARD), Product.catalog (NoteTemplate, default ARABIC_STANDARD), Product.nameEn (optional string), Product.needsPicture (boolean, default false), NoteLine.recipientName (optional string). Create ProductImage (id, productId, cloudinaryPublicId, version, width, height, position int 1 to 3, createdAt) with a unique constraint on (productId, position). A product with catalog ENGLISH_PICTURE must have a non-empty nameEn (enforce with a zod rule in the service layer and a database check constraint). The migration must backfill every existing row to ARABIC_STANDARD and must be reversible; test it on a copy of seeded data.
2. Shared counter: confirmNote keeps using the single NoteCounter for both templates. Add a test with 30 concurrent confirmations alternating templates that produces 30 distinct consecutive numbers.
3. Template registry: create src/pdf/templates/index.ts mapping each NoteTemplate to a renderer function and a data validator. Move the current Arabic renderer behind the key ARABIC_STANDARD without changing its output. Add a placeholder renderer for ENGLISH_PICTURE that throws a clear not-implemented error (it is built in the next task). renderNotePdf(note) must select the renderer from note.template.
4. Services: createDraft, updateDraft, supersedeNote and duplicateNote carry the template. The default template is taken from the customer when a draft is created and can be changed on the draft; changing it re-validates the lines against the catalog of the new template and returns the lines that no longer match (do not delete them). A note's template cannot change after confirmation; supersede may create a new version with another template.
5. Catalog scoping: every product search, match and list function takes the template and only returns products of that catalog. Add this scoping at the service layer and cover it with tests so an Arabic-catalog product can never be returned for an English note and the other way around.
6. Admin web screens: the customer form gets a Default template selector (Arabic standard or English with pictures). The products list gets a Catalog tab or filter (Arabic note products, English picture note products) and the product form shows the fields that belong to the chosen catalog (English print name, Arabic spoken names, needs-picture flag) without picture upload yet.
7. Clean data: do not add any English-catalog products, customers or pictures to the seed or to any migration. The English catalog starts empty and all of it is entered from the website. Leave the existing Arabic seed data as it is, make sure the seed script refuses to run when NODE_ENV is production, and have the tests create their own data with factories.
8. Archive and reports: show the template as a column and filter in the archive; the dashboard aggregations gain an optional template filter and a per-template split in the daily totals (voided and superseded rules unchanged).
9. Tests: migration and backfill, catalog scoping, template change on a draft, shared counter concurrency, registry selection, unchanged Arabic PDF visual tests, and one Playwright test that an admin can create a customer with the English default template and see it in the archive after a note is created with a stubbed renderer.

Done when: migrations apply to an empty and to a populated database, all existing tests and the Arabic PDF visual tests pass unchanged, new tests pass, and lint and typecheck pass. Summarize decisions that are not in the plan.
```

## Prompt E2: Cloudinary and product picture management

This lets the admin add pictures to English products from the website and gives the renderer a safe way to fetch them.

```text
Read AGENTS.md and docs/EN-PICTURE-PLAN.md (sections: Design, Steps required from you). The data model from the previous task exists. Implement Cloudinary integration and picture management on the website. There are no pictures in Cloudinary yet; they will be uploaded from the admin screen.

1. Environment: CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, CLOUDINARY_API_SECRET, CLOUDINARY_FOLDER (default italian-notes/products). Add them to .env.example. Secrets are server-only: never send the API secret or put it in client code, logs or the repo.
2. Service layer in src/server/images with an ImageStore interface (signUpload, destroy, deliveryUrl, fetchForPdf) and two implementations: a Cloudinary one (use the official cloudinary package) and an in-memory fake used by every test. Pick the implementation from env; if Cloudinary variables are missing, the app still starts and the picture features show a clear Arabic message.
3. Upload flow: an authenticated route POST /api/products/[id]/images/sign (ADMIN and OWNER only, rate limited) returns a signed upload payload limited to the product's folder, allowed formats (png, jpg, webp) and a 10 MB size; the browser uploads directly to Cloudinary; a second route POST /api/products/[id]/images confirms with the returned public id and version, reads width and height from Cloudinary's response, validates with zod and stores a ProductImage row. Maximum 3 pictures per product; reject more with a clear message.
4. Product picture UI (Arabic, RTL, mobile friendly) on the English catalog product form: drag and drop or file picker for up to 3 pictures, thumbnails (small delivery URLs with automatic format and quality), reorder (position 1 to 3), delete (removes the row and destroys the Cloudinary asset), replace, upload progress and errors. Show a warning on any picture under 800 px on its long side. Clear needsPicture automatically when the product has at least one picture.
5. Delivery URLs: deliveryUrl(publicId, version, preset) builds Cloudinary URLs with transformations for three presets: thumb (fit inside 200 by 140, f_auto, q_auto), pdf (fit inside the maximum picture size from docs/TEMPLATE-SPEC-EN-PICTURE.md, no padding and no background change, f_png where the source has transparency and f_jpg otherwise, q_auto:good, 2x resolution of the printed size) and original. Version is part of the URL so replaced pictures are never cached stale. The maximum picture size is read from the Setting table (a default from the sample note, set precisely in the renderer task).
6. PDF fetch cache: fetchForPdf(productImage) downloads the pdf preset once, retries twice with backoff, stores it on disk under a cache directory keyed by public id, version and preset, and returns a Buffer or a data URI. Add cache cleanup for versions no longer used. Export a function that returns the pictures for a list of products in parallel with a limit of 4 concurrent downloads and a result object that marks missing or failed pictures instead of throwing.
7. Bulk import: an admin page where I select many picture files at once; match each file name to a product (normalize the name: ignore case, spaces, dashes, underscores and the file extension; match against the English print name), show a preview table of matched, ambiguous and unmatched files, let me fix matches by dropdown, then upload the confirmed ones with a progress bar and a final report. Do not build any CSV or spreadsheet import: all products and customers are entered by hand in the website. The bulk import only adds pictures to products that already exist and never creates or deletes products.
8. Arabic alias helper: a Suggest Arabic names button on the English product form that asks the existing LLM provider for 3 to 5 likely spoken Egyptian Arabic names for the English print name, shows them as editable chips, and saves them as aliases only when I confirm.
9. Admin list Products without pictures (needsPicture true or no ProductImage rows) with a link to each product; show a count on the admin home page.
10. Security and quality: check the uploader's role on every route, sniff the real file type, strip nothing from the original, audit uploads, deletes and replaces, and log Cloudinary errors without secrets. Add the unit tests with the fake store: signing limits, max 3 pictures, ordering, delete, URL presets, cache hit and miss, retry then failure result, file name matching rules. Add a Playwright test that uploads a fixture picture through the UI with the fake store and sees it on the product.

Done when: with real Cloudinary credentials I can add a product, upload up to 3 pictures, reorder and delete them from the website, bulk import pictures, and lint, typecheck and all tests pass without network access. Summarize anything you could not verify without real credentials.
```

## Prompt E3: The English picture PDF renderer

This is the key prompt for the look of the note: it rebuilds your sample as HTML, proves the match against your Word-exported PDFs, and changes nothing in the design.

```text
Read AGENTS.md and docs/EN-PICTURE-PLAN.md (sections: Decisions and scope, Design). Reuse the approach of the Arabic renderer in src/pdf (HTML rendered to PDF by headless Chromium, embedded fonts, real selectable text, visual regression tests). The reference files are in reference/en-picture: two sample .docx files and a Word-exported PDF of each (treat the PDFs as ground truth), and reference/fonts. Never modify anything in reference/.

Goal: implement the ENGLISH_PICTURE renderer so the generated PDF is visually IDENTICAL to what Word produces for the samples. This is a faithful reproduction. Do not improve, restyle or fix anything in the template (not the footer, the QR code position, the watermark, picture sizing, spacing, wording or colours), even if something looks imperfect. If you think something is wrong, list it in your summary and leave it exactly as it is.

Step 1: Analyze.
- Unzip both .docx files and read document.xml, styles, headers, footers, numbering and word/media. Write docs/TEMPLATE-SPEC-EN-PICTURE.md with: A4 portrait and margins, every font family, size, weight and colour, the title, the date, number (red) and customer line, the table column widths, row heights, borders and header fill, how pictures are sized and aligned in the cells (including the row with two pictures in sample 1008), the maximum picture size that fits a cell, the watermark position, size and opacity, the receipt sentence, the three signature labels, and the footer with the QR code. Extract the logo, watermark and QR image from the media folder into src/pdf/assets without altering them. Copy the needed fonts into src/pdf/fonts and load them with @font-face; if a font is missing, stop and tell me which one instead of substituting.
- Rasterize the two reference PDFs to PNG at 150 DPI into tests/fixtures/en-picture and look at them.

Step 2: Build src/pdf/templates/english-picture.ts.
- Data (zod-validated): customerName, number, date (DD/MM/YYYY), lines (productNameEn, quantity, recipientName optional, pictures: array of up to 3 data URIs or null). There are no style options or switches; the design is fixed to the spec.
- Layout from the spec: 7 rows per page. The last page is padded with empty rows to 7 rows, numbered like the sample (01 to 07). More than 7 lines continue on following pages in the same design, with the header and table heading repeated at the top of each page, and the receipt sentence and signature block only on the last page. Never split a row across pages. Do not add any element that is not in the samples (no page numbers, no total row, no extra text).
- Pictures: up to 3 per row, side by side, scaled to fit inside the picture cell with the same size limits, alignment and spacing as the samples. A line with no picture prints an empty picture cell.
- Recipient name: printed as in sample 1008: the item name followed by a dash, then the Arabic name on the next line, with the same font, size, weight and colour as the sample. It must be real Arabic text with correct right-to-left shaping inside the left-to-right layout (dir and unicode-bidi isolate).
- Header, number, watermark, receipt sentence, signature labels and footer: reproduce exactly as the Word-exported PDFs show them. If the Word PDFs show the QR code touching or overlapping the footer text, reproduce that too.

Step 3: Render. Export renderEnglishPicturePdf(data) returning a Buffer through the existing Chromium pool (reuse the same instance and the concurrency limit). Wire it into the template registry and make confirmNote fetch the pictures with the picture fetch function from the images service (missing pictures become null, never an error), then render and store the PDF as for the Arabic template.

Step 4: Prove the match.
- Fixtures: the data of both samples (note 1004 for CARPITURE with the 7 New Berlin lines; note 1008 with the Monaco, Marley and Queen Corner lines, the Arabic recipient names and the empty seventh row) and the picture files extracted from the sample .docx media, served through a fake image store so the test never uses the network.
- Test A (match): render both samples and compare with the rasterized reference PDFs at 150 DPI with pixelmatch or odiff, ignoring anti-aliasing. Pass when under 0.3 percent of pixels differ and no element is shifted. Do not loosen the threshold to pass. On failure write expected, actual and diff PNGs to tests/output and print the percentage. If a remaining difference comes from a font or an engine difference, stop and explain it with the diff images.
- Test B (pagination): 8 lines make 2 pages with the header repeated, the receipt sentence and signatures only on page 2; 14 lines make 2 full pages; a row with 0 pictures and a row with 3 pictures; a very long item name; a recipient name with Arabic and Latin digits.
- Verify with pdffonts that fonts are embedded and with pdftotext that the English and Arabic texts extract correctly.
- Add pnpm pdf:en:sample (writes out/en-sample-1004.pdf and out/en-sample-1008.pdf) and pnpm pdf:en:diff (side by side and a 50 percent overlay with the reference) so I can inspect them myself.

Done when: tests A and B pass, docs/TEMPLATE-SPEC-EN-PICTURE.md exists, the Arabic visual tests still pass, and lint, typecheck and all tests pass. In the summary report the mismatch percentage for both samples, the maximum picture size you measured, and anything in the template that looks like a defect and that you left unchanged.
```

**Your check before merging:** run pnpm pdf:en:sample, then compare each output with your Word-exported sample at 200 percent zoom and check the logo, table lines, pictures, red number, recipient names and footer.

## Prompt E4: Arabic input to English note

This connects the keeper's voice and typing flow to the new template, so he speaks Arabic and the PDF prints the English product names with pictures.

```text
Read AGENTS.md and docs/EN-PICTURE-PLAN.md (sections: Decisions and scope, Design). The template system, the English catalog, the picture service and the English PDF renderer already exist. Make the website's note creation flow template-aware. Do not change anything for Telegram.

1. Template selection: when the keeper picks a customer, the draft takes the customer's default template and shows a clear Arabic badge (note with pictures in English, or standard Arabic note). A switch on the review screen changes the template; changing it re-matches the lines against the other catalog, keeps lines that still match, and turns the others red with their spoken text kept.
2. Voice and text pipeline: the customer and product lists sent to the extraction step are the catalog of the draft's template only. For the English catalog send, for each product, its id, English print name and Arabic spoken names (aliases). The spoken or typed input stays Arabic. Update the prompt so the model: picks only ids from the list, never invents a product, returns null when unsure, understands Egyptian Arabic number words and digits, and extracts an optional end-customer name per line written like a dash followed by a name, or after words such as ل, للعميل, باسم (store it in recipientName exactly as spoken, trimmed). Keep the destination logic of the Arabic template unchanged.
3. Matching: keep the same normalization, fuzzy matching, candidates and GREEN, YELLOW and RED levels. Add an English-name match so that a keeper who types or says a Latin name (for example Monaco) still matches. Learned aliases are saved per catalog.
4. Review screen for the English template (Arabic, RTL, mobile first, 48 px targets): one card per line showing the product thumbnail (small Cloudinary preset), the English print name, a quantity stepper, an editable recipient name field, and the same line states as today. Pictures are not required to confirm. A product without a picture shows a neutral placeholder and a small note that it will print without one.
5. Add as new product on a RED line in the English template: the keeper types or confirms the English print name (offer an AI suggestion translated from his spoken Arabic text that he can edit), the product is created in the English catalog with the spoken text as an Arabic alias, needsReview true and needsPicture true, and is selected for the line. It appears in the admin Products without pictures list.
6. Live preview: a Preview PDF button on the review screen renders the draft with the English renderer (watermarked DRAFT is not needed; use the real layout with a placeholder number) so the keeper can look at the real page before confirming. The preview must not consume a note number.
7. Confirm and after: confirmNote uses the shared counter, fetches pictures, renders the English PDF and stores it. The result screen shows the number, the PDF preview and Share, Print, Download and New note buttons exactly as for the Arabic note. Duplicate last note keeps the template and the recipient names; supersede and void behave as before.
8. Recent customers on the keeper home screen show a small template badge. The archive PDF links and the resend/download actions work for both templates.
9. Owner dashboard and reports: add a template filter to the dashboard, a per-template split in the daily, weekly and monthly emails (notes and units), and a Top products list per catalog. Excel and CSV exports include the template, the English print name and the recipient name columns.
10. Fakes and fixtures: extend the AI fixtures in tests/fixtures/voice and tests/fixtures/text with at least 20 English-catalog cases in Egyptian Arabic, including: Monaco and Marley examples with end-customer names, Latin and Arabic mixed names, quantities as words and digits, missing quantity, unknown product, switching template mid-draft, and a note with 8 or more lines. Add pnpm ai:eval for the English catalog that runs against the real provider when OPENAI_API_KEY is set and prints per-line accuracy.
11. Tests: unit tests for template switching and re-matching, recipient extraction, English-name matching, add-as-new-product in the English catalog, preview without consuming a number; component tests for the English review card states; Playwright on a mobile viewport with the fake AI provider and fake image store: create a CARPITURE note by text with recipients, fix a YELLOW line, add a new product on a RED line, switch the template and back, confirm, and check that the PDF text contains the number, customer, English names and the Arabic recipient names, and that the archive shows the template.

Done when: on a 360 px wide viewport I can create an English picture note for CARPITURE by voice and by typing, review and fix it, preview the real PDF, confirm it and get the PDF, the Arabic note flow is unchanged, and lint, typecheck and all tests pass.
```

## Prompt E5: Hardening, performance and QA

This makes the feature safe to use daily and fast enough with pictures, then proves it with a QA pass.

```text
Read AGENTS.md and docs/EN-PICTURE-PLAN.md (all sections). The English picture note works end to end. Harden it and measure it. Do not add features.

1. Performance baseline first, no code change: measure and write docs/EN-PICTURE-PERFORMANCE.md with numbers for: time to confirm and render an English note with 7 pictures and with 14 pictures (cold cache and warm cache), time spent downloading pictures, Chromium render time, PDF file size, the product admin page and the review screen on a mobile Lighthouse profile, and the product list query time. Then fix what is slow and re-measure. Targets: warm-cache confirm under 3 seconds for 7 lines, PDF under 1.5 MB for 7 pictures, review screen and product list Lighthouse performance 90 or more. Typical fixes: right-sized Cloudinary presets, f_auto and q_auto on thumbnails, lazy loading, a database index on ProductImage.productId and Product.catalog, warming the picture cache when a product's picture is saved.
2. Cloudinary failure behavior: simulate timeouts, 404s and 429s with the fake store; the note must still confirm with a placeholder and a logged warning, the admin Products without pictures list must show the affected products, and a retry button must re-render a stored note once the picture is available (as a superseding version only if the owner approves).
3. Concurrency: render 20 English notes concurrently with pictures through the Chromium pool without errors or memory growth, and keep the concurrency limit.
4. Security review: all picture routes require the right role; signed upload parameters cannot be reused for another folder; uploaded file type is checked; the Cloudinary secret never reaches client bundles (add a build test that greps the client output); picture deletes are audited; unauthenticated access to PDFs and routes is rejected (extend the existing route test to the new routes).
5. Data safety: a script pnpm images:audit that lists ProductImage rows whose Cloudinary asset is missing and Cloudinary assets in the folder that no row uses (report only, never delete automatically). Backup notes: the database backup already covers rows; document in docs/DEPLOY.md that Cloudinary holds the originals and how to export them.
6. Documentation: update README, AGENTS.md (template system, catalogs, image service, enhancement switches), docs/DEPLOY.md (Cloudinary variables as host secrets, picture cache directory and its volume), and add an Arabic section to docs/KEEPER-GUIDE.md for creating a note with pictures, adding a recipient name and previewing the PDF. Add docs/ADMIN-GUIDE-PICTURES.md in Arabic: add a product, upload pictures (size and background advice), bulk import, the products-without-pictures list.
7. QA: write docs/EN-PICTURE-QA.md with at least 25 scenarios and expected results (voice, typing, recipient names, template switch, unknown product, product without picture, 8 and 14 lines, void, supersede, duplicate, archive filters, reports per template, Cloudinary down, slow network) and automate as many as possible in Playwright with the fake providers on mobile and desktop viewports. Run the whole suite, including both PDF visual test sets, and write docs/EN-PICTURE-QA-REPORT.md with results and known gaps.

Done when: the performance targets are met or the gaps are explained with numbers, all tests and both PDF visual suites pass, the docs exist, and lint and typecheck pass.
```

**After this:** run the pilot, using the English note in the app next to Word for a few days, and adjust the enhancement switches or picture box size from the feedback.

## Risks and open points

The main risk is the exact match of the PDF to your samples; the rest are manageable with the fallbacks below.

| Risk or open point | Mitigation |
| --- | --- |
| Pixel match differs from Word because the samples were made in Word | E3 compares against PDFs exported from Word, and reports any remaining font or engine difference with diff images instead of loosening the threshold |
| Small or inconsistent pictures (some sample pictures are only about 130 by 170 px) | The upload screen warns under 800 px; Cloudinary resizes each picture to the sample's printed size without changing its look |
| Keeper says a product name the app does not know | Arabic aliases on every English product, an AI helper to suggest them, learning from corrections, and Add as new product in the flow |
| Product without a picture at confirm time | Note still confirms with a placeholder; admin list shows what to fix |
| Cloudinary slow or down at confirm time | Disk cache, two retries, placeholder fallback, and a retry that re-renders as a new version |
| Numbers out of date order in the old samples (1008 dated before 1004) | The app assigns number and date together on confirm, so they cannot go out of order |
| Pictures not uploaded yet | E2 builds the bulk import so pictures can be added in one sitting after the feature is finished |

**Open points to confirm when you review the PDFs**

- Whether the 7 rows per page rule should change once you see a real 8-line note.
