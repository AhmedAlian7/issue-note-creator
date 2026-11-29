import "dotenv/config";
import { ProviderQuotaExhausted } from "../src/ai/groq";
import { normalizeArabic } from "../src/ai/matching";
import { parseIssueText } from "../src/ai/text";
import { openaiTextExtractor } from "../src/ai/text/openai";
import { catalog } from "../tests/fixtures/telegram/catalog";
import { fixtures } from "../tests/fixtures/telegram/cases";

if (!process.env.OPENAI_API_KEY) {
  console.log("Skipped text evaluation because OPENAI_API_KEY is unset.");
} else {
  const failures: string[] = [];
  let lines = 0;
  let correctLines = 0;
  let correctMessages = 0;
  let responses = 0;
  let quotaExhausted = false;
  for (const { name, text, expected } of fixtures) {
    if (quotaExhausted) {
      lines += expected.lines.length;
      failures.push(
        `${name} — skipped after OpenAI exhausted its credit balance`,
      );
      continue;
    }
    let failure: string | undefined;
    const actual = await parseIssueText(text, {
      catalog,
      extractor: openaiTextExtractor,
      onFallback: (error) => {
        quotaExhausted = error instanceof ProviderQuotaExhausted;
        failure = quotaExhausted
          ? "OpenAI credit balance exhausted"
          : error instanceof Error && "status" in error
            ? `provider HTTP ${error.status}`
            : "provider or response validation failure";
      },
    });
    if (failure) {
      lines += expected.lines.length;
      failures.push(`${name} — ${failure}`);
      continue;
    }
    responses++;
    const issues = [];
    if (actual.customer.id !== expected.customer.id) issues.push("customer");
    if (
      actual.flags.multipleNotesDetected !==
        expected.flags.multipleNotesDetected ||
      actual.flags.unknownWordsDetected !== expected.flags.unknownWordsDetected
    )
      issues.push("flags");
    for (
      let i = 0;
      i < Math.max(expected.lines.length, actual.lines.length);
      i++
    ) {
      const want = expected.lines[i];
      const got = actual.lines[i];
      lines++;
      if (
        want &&
        got &&
        got.productId === want.productId &&
        got.quantity === want.quantity &&
        got.isDestination === want.isDestination &&
        normalizeArabic(got.remarks ?? "") ===
          normalizeArabic(want.remarks ?? "")
      )
        correctLines++;
      else issues.push(`line ${i + 1}`);
    }
    if (issues.length) failures.push(`${name} — ${issues.join(", ")}`);
    else correctMessages++;
  }
  const accuracy = (correct: number, total: number) =>
    `${correct}/${total} (${((100 * correct) / total).toFixed(1)}%)`;
  console.log(`Per-line accuracy: ${accuracy(correctLines, lines)}`);
  console.log(
    `Per-message accuracy: ${accuracy(correctMessages, fixtures.length)}`,
  );
  console.log(`Provider responses scored: ${responses}/${fixtures.length}`);
  console.log("Failures");
  console.log(failures.length ? failures.join("\n") : "None");
  if (failures.length) process.exitCode = 1;
}
