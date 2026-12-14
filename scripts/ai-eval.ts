import "dotenv/config";
import { fixtures, catalog } from "../tests/fixtures/voice/load";
import { groqTranscriber, groqExtractor } from "../src/ai/groq";
import { parseVoice } from "../src/ai/pipeline";
import { extractPicture } from "../src/ai/groq";
import {
  voiceCases,
  catalog as english,
} from "../tests/fixtures/voice/picture";
import { textCases } from "../tests/fixtures/text/picture";
import { setCases, setCatalog } from "../tests/fixtures/voice/sets";
if (process.env.OPENAI_API_KEY) {
  let total = 0,
    correct = 0;
  for (const [i, example] of [
    ...voiceCases,
    ...textCases,
    ...setCases,
  ].entries()) {
    const { transcript, lines } = example;
    try {
      const { draft } = await parseVoice(
        transcript,
        "sourceSetId" in lines[0] ? setCatalog() : english,
        {
          transcriber: groqTranscriber,
          extractor: {
            extract: (text, catalog) => extractPicture(text, catalog, true),
          },
        },
      );
      for (let j = 0; j < Math.max(lines.length, draft.lines.length); j++) {
        const expected = lines[j],
          actual = draft.lines[j];
        const ok =
          expected &&
          actual &&
          expected.productId === actual.productId &&
          expected.quantity === actual.quantity &&
          (!("sourceSetId" in expected) ||
            (expected.sourceSetId === actual.sourceSetId &&
              "level" in expected &&
              expected.level === actual.level)) &&
          expected.recipientName === actual.recipientName;
        total++;
        if (ok) correct++;
        console.log(ok ? "PASS" : "FAIL", "English case", i + 1, "line", j + 1);
      }
    } catch {
      total += lines.length;
      console.error("Provider or validation failure for case", i + 1);
      process.exitCode = 1;
    }
  }
  console.log(
    "English per-line accuracy:",
    correct + "/" + total,
    ((correct / total) * 100).toFixed(1) + "%",
  );
} else console.log("Skipped English evaluation: OPENAI_API_KEY is unset.");
if (!process.env.GROQ_API_KEY) {
  console.log("Skipped voice evaluation: GROQ_API_KEY is unset.");
} else {
  let total = 0,
    correct = 0;
  for (const { transcript, expected } of fixtures) {
    try {
      const { draft } = await parseVoice(transcript, catalog, {
        extractor: groqExtractor,
        transcriber: groqTranscriber,
      });
      const count = Math.max(expected.lines.length, draft.lines.length);
      for (let i = 0; i < count; i++) {
        const want = expected.lines[i],
          actual = draft.lines[i];
        const ok =
          !!want &&
          !!actual &&
          actual.productId === want.productId &&
          actual.quantity === want.quantity &&
          actual.remarks === want.remarks;
        total++;
        if (ok) correct++;
        console.log(ok ? "PASS" : "FAIL", transcript, "line", i + 1);
      }
    } catch {
      total += expected.lines.length;
      console.error("Provider or validation failure:", transcript);
      process.exitCode = 1;
    }
  }
  console.log(
    `Per-line accuracy: ${correct}/${total} (${((100 * correct) / total).toFixed(1)}%)`,
  );
}
