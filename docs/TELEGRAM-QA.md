# Telegram pilot QA

Run on staging with a dedicated bot, an owner or admin, and two test keepers. Seed customer **شركة MENON** with alias **مينون**, and products **ثلاثية قشرة**, **ثنائية قشرة**, **ثلاثية سيدني**, **ثنائية سيدني** and **كرسي طوكيو**. Give **ثلاثية سيدني** the alias **ثلاثية سدني**. Leave **خزانه مرجان** and customer **مجهول** absent initially. Use a fresh draft for each scenario unless the steps say to continue. Record the phone OS, app revision, note numbers and any failed step.

Send this exact example at the first step.

```text
اذن مينون 2 ثلاثيه قشره
2ثنائيه قشره
4 ثلاثيه سدني
2 ثنائيه سيدني
7 كرسي طوكيو
```

| # | Action | Expected result |
| --- | --- | --- |
| 01 | Send the example in private chat. | The bot finds MENON and displays five lines in order, with quantities 2, 2, 4, 2 and 7. Total is 17. Run scenario 12 next. |
| 02 | Send `7 كرسي طوكيو` alone. | The bot asks for the customer. Choose MENON or type `مينون` to proceed. |
| 03 | Send an order for MENON and `كرسي طوكيو` on a separate line without a quantity. | The bot asks for the quantity. Reply `٣` and verify the total is 3. |
| 04 | Send `اذن مينون 8 خزانه مرجان`. Tap **إضافة كمنتج جديد**, then confirm the name. | One product is added and the draft shows quantity 8. |
| 05 | Send `اذن مجهول 7 كرسي طوكيو`. Tap **تواصل مع المسؤول** and then type `مينون`. | The bot explains how to add a customer. It resolves the draft to MENON after the reply. No customer called مجهول is created. |
| 06 | Send `كرسي طوكيو` without either field. Reply `١. مينون`, then `٣`. | The bot resolves the numbered customer answer and then the remaining quantity. The draft totals 3. |
| 07 | Open a draft containing three Tokyo chairs. Send `خلي كرسي طوكيو 8`. | The review updates to eight chairs. |
| 08 | Continue scenario 07. Tap Edit, row 01, Change quantity, then type `٩`. | The review updates to nine chairs. |
| 09 | After scenario 08, tap Undo. | The review returns to eight chairs. |
| 10 | Tap Cancel on the current review. On another draft send `/cancel`. | Each draft closes. Neither creates an issued note or sends a PDF. |
| 11 | Set the staging expiry to 2 minutes and leave a review idle through expiry. Tap its old Confirm. | An expiry reminder appears at most once. The old button creates no note. Restore the original setting. |
| 12 | On the example draft, tap Confirm rapidly twice. | One note number is issued and one PDF arrives. Verify the five rows in the PDF and record the number. |
| 13 | Send an order for three Tokyo chairs. Use Telegram's edit function on that message to change it to five. | The preview shows five. A button from the prior draft revision cannot confirm it. |
| 14 | Send `/last`, then tap the note from scenario 12. | The list includes the note and tapping it sends its PDF. |
| 15 | Send `/resend <number>` using the number from scenario 12. | The same PDF is delivered again with the original number. |
| 16 | Revoke a test keeper on the Telegram admin page. From that keeper's phone send `/help` and tap an old preview button. | Both interactions are denied and produce no PDF. |
| 17 | Add the staging bot to a test group and mention it with an order. | The group receives no reply and no note is issued. |
| 18 | Send a voice message from a linked account in private chat. | The bot asks for text. The conversation state stays as it was before the voice message. |
| 19 | Switch a phone to a slow connection while resending the PDF from scenario 12, then let connectivity recover. Send the command once. | The original PDF arrives once for that command. If Telegram retries the same webhook update, only one send is processed. The simulator holds the fake Telegram send while redelivering the update. |
| 20 | Use the default preview setting and send the example. View on Android and iPhone. | The review shows an RTL table with pipes, remarks beneath their item and a Cairo date. |
| 21 | Select **قائمة مرقمة** and send the example. | Each item occupies one list row, including its remarks. The preview has no pipes and Arabic names and quantities remain readable. |
| 22 | Select **صورة** and submit an order. Edit a quantity, return to review and confirm. | The bot shows the PDF layout as a photo with review buttons and a blank issue number. The photo reflects the edit and the confirmed PDF has an issued number. Check it on Android and iPhone. |
| 23 | Export pilot failures after the question and correction scenarios. | JSON Lines contains the original input, first guess, latest result and any questions. An unmodified order that needed no questions is omitted. |

Confirm the protected health probe, registration and webhook info on the staging host before starting real-device QA. The dedicated **Telegram pilot scenarios** CI job runs the script through the webhook and fake Telegram transport. It advances stored timestamps for time-based scenarios and checks image bytes and message controls. Phone rendering, real Telegram delivery and public TLS require staging verification.
