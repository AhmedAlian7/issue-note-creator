> Shared catalog update, December 2026. Both designs use the same products, sets, aliases and optional piece pictures. Use displayName for printing. Switching designs preserves selected lines. Earlier catalog separation and rematching instructions are superseded.

# English picture acceptance scenarios

Use an isolated migrated database and fake AI and pictures. Run the browser cases once with Pixel 7 defaults and again with E2E_DESKTOP=1. The CARPITURE flow fixes the mobile width at 360 px. Give each case its own data. Never seed production. For raster checks install Poppler and use the untouched Word exports. See [results](EN-PICTURE-QA-REPORT.md) for what ran.

Browser references below are Playwright spec names under tests/e2e. Unit references are Vitest file names under tests/unit. Each row describes an action and the expected outcome.

| # | Exercise | Expected result | Coverage |
| --- | --- | --- | --- |
| 1 | Admin selects English as customer default | New draft inherits the English template | Browser note-templates |
| 2 | Select CARPITURE before capture | The English picture badge appears | Browser picture-note |
| 3 | Speak the fake microphone sample | Recording stops, Arabic recipient appears, issue opens a PDF | Browser picture-note |
| 4 | Type Arabic digits and Monaco in Latin letters | Correct English piece and quantity 2 appear | Browser picture-note |
| 5 | Enter recipients after a dash, باسم and للعميل | Names stay with their lines and extract from the PDF in Arabic | Browser picture-note |
| 6 | Correct a yellow Marley match | Selected candidate turns green | Browser picture-note |
| 7 | Add an unknown red item, edit the suggested English name | New English piece prints the edited name and awaits pictures | Browser picture-note, unit picture-flow |
| 8 | Switch to Arabic and back | Unmatched text survives and the English selection and recipient return | Browser picture-note |
| 9 | Review a mixed list of pictured and unpictured pieces | Thumbnail and neutral missing labels coexist, no horizontal overflow | Browser picture-note |
| 10 | Preview before issuing | PDF renders with temporary number, counter unchanged | Browser picture-note, unit picture-flow |
| 11 | Confirm the mixed note | Number, buyer, all English labels and recipients extract from the stored PDF | Browser picture-note |
| 12 | Filter the archive by template | English notes show the English badge | Browser note-templates |
| 13 | Upload a large transparent PNG together with a small one | Resized image preserves alpha, small image warns | Browser product-images |
| 14 | Interrupt the second upload then save again | Only the remaining file retries, one product exists | Browser product-images |
| 15 | Reorder and replace the first picture | New order and replacement thumbnail persist | Browser product-images |
| 16 | Confirm deletion | Row and asset removed, actor and changes audited | Browser product-images, unit images |
| 17 | Race four upload confirmations on one product | Exactly three slots commit, another signature is refused | Unit images |
| 18 | Change signed folder, product, MIME or reuse a consumed ticket | Signature changes, invalid bytes and ticket reuse fail | Unit images |
| 19 | Import CSV then match a named picture | Preview identifies create or update, selected upload completes | Browser product-images |
| 20 | Match ambiguous and unknown filenames | Multiple matches remain distinguishable, unknown files have no match | Unit images |
| 21 | Issue eight lines with one unavailable asset | Two pages, last padded, blank picture cells, product listed | Browser picture-recovery, unit English PDF |
| 22 | Issue 14 lines with pictures | Two full pages, repeated header and final signatures | Browser picture-recovery, unit English PDF |
| 23 | Render zero and three pictures plus a long item name | Blank cell, fitted group, no extra sheet | Unit English PDF |
| 24 | Simulate timeouts for every fetch | Three attempts, safe warning, confirmed PDF and affected product listed | Unit picture-outage |
| 25 | Simulate HTTP 404 with an existing row | Missing cell remains printable, admin sees the product | Unit picture-outage |
| 26 | Simulate HTTP 429 | Retries stop, confirmation succeeds, no provider payload logged | Unit picture-outage |
| 27 | Delay fetching the issued PDF | Print waits for both pages, then enables | Browser picture-recovery |
| 28 | Cancel owner approval or retry while still unavailable | No new version, original bytes preserved | Browser picture-recovery |
| 29 | Replace the failed picture and approve retry | Version 2 uses the same number, original still downloadable, replay rejected | Browser picture-recovery |
| 30 | Duplicate the revision | New draft retains template and recipient names | Browser picture-recovery |
| 31 | Compare English and Arabic CSV exports | Only English contains the test item and superseded lines are excluded | Browser picture-recovery |
| 32 | Void the duplicate with a reason | Voided filter finds it and report totals exclude its 14 lines | Browser picture-recovery |
| 33 | Compare daily totals by template | Confirmed units and counts split correctly, superseded and voided notes omitted | Unit note-templates |
| 34 | Request image routes and both PDF modes anonymously | HTTP 401, no file or signature disclosed | Browser api-security |
| 35 | Try image management as keeper and retry as keeper or admin | HTTP 403, only owner may approve picture retry | Browser api-security |
| 36 | Submit 20 English renders simultaneously | One browser, peak two contexts, 20 valid one-page PDFs, zero contexts retained | Unit picture-pool |
| 37 | Request the same asset concurrently then change its version | One download per key, at most four concurrent downloads | Unit images |
| 38 | Compare inventory across pages, older prefixes and a failed listing | Exact missing rows and unused IDs, no partial report on API error | Unit image-audit |
| 39 | Compare both English and both Arabic Word fixtures at 150 DPI | English below 0.3%, Arabic below 0.2%, English ink edges within one pixel | Unit visual suites |
| 40 | Build with the CI probe secret | Static output contains neither the secret value nor its variable name | Build |
| 41 | Rehearse an original export and restore in a staging cloud | Counts, checksums, restored IDs, PDFs and cold preview agree | Manual pilot |
| 42 | Test a real phone and slow cellular link with representative artwork | Inspect thumbnails, recipient shaping, print quality and OS share sheet, log elapsed time | Manual pilot |
