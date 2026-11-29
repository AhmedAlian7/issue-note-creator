import { ar } from "@/lib/i18n";
import {
  defaults,
  thresholds,
  transcriptInput,
  type Catalog,
  type Extractor,
} from "../contracts";
import { match } from "../matching";
import {
  parsedDraft,
  textExtraction,
  type ParsedDraft,
  type TextExtraction,
} from "./contracts";
import { firstNote, normalizeIssueText, preparse } from "./rules";

export {
  parsedDraft,
  textExtraction,
  type ParsedDraft,
  type TextExtraction,
} from "./contracts";

type TextContext = {
  catalog: Catalog;
  // Use the same Setting value (voiceThresholds) as the voice pipeline.
  limits?: typeof defaults;
  extractor?: Extractor<TextExtraction>;
  timeoutMs?: number;
  onFallback?: (error: unknown) => void;
};

async function extract(
  text: string,
  context: TextContext,
  limits: typeof defaults,
) {
  const { catalog, extractor } = context;
  const fallback = preparse(text, catalog, limits);
  if (extractor) {
    const controller = new AbortController();
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
      const timeout = new Promise<never>((_, reject) => {
        timer = setTimeout(() => {
          const error = new Error("Text extraction timed out");
          reject(error);
          controller.abort(error);
        }, context.timeoutMs ?? 10000);
      });
      const result = await Promise.race([
        extractor.extract(normalizeIssueText(text), catalog, {
          signal: controller.signal,
          hints: fallback,
        }),
        timeout,
      ]);
      return textExtraction.parse(result.draft);
    } catch (error) {
      context.onFallback?.(error);
    } finally {
      clearTimeout(timer);
    }
  }
  return fallback;
}

export async function parseIssueText(
  text: string,
  context: TextContext,
): Promise<ParsedDraft> {
  const note = firstNote(transcriptInput.parse(text));
  const limits = thresholds.parse(context.limits ?? defaults);
  const raw = await extract(note.text, context, limits);
  const { products, customers } = context.catalog;
  const customerText = raw.customerText.trim();
  const { id, candidates, level } = match(
    customerText,
    raw.customerId,
    customers,
    limits,
  );
  const lines = raw.lines.map((line) => {
    const {
      id: productId,
      candidates,
      level,
    } = match(line.spokenText, line.productId, products, limits);
    return {
      ...line,
      productId,
      candidates,
      level,
      remarks: line.remarks?.trim() || ar.notes.defaultRemarks,
    };
  });
  return parsedDraft.parse({
    originalText: text,
    customer: { id, spokenText: customerText, candidates, level },
    lines,
    flags: {
      multipleNotesDetected: note.multipleNotesDetected,
      unknownWordsDetected:
        Boolean(customerText && !id) || lines.some((line) => !line.productId),
    },
  });
}
