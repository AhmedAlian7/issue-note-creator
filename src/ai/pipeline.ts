import {
  extraction,
  pictureExtraction,
  transcriptInput,
  defaults,
  type Catalog,
  type Extractor,
  type Transcriber,
} from "./contracts";
import {
  fallbackSelections,
  verifySelections,
  type PictureLine,
} from "./set-selection";
import { match, normalize } from "./matching";
import { recoverQuantity } from "./quantity";
import { ar } from "@/lib/i18n";
export function verifyLine(
  line: import("./contracts").Extraction["lines"][number],
  transcript: string,
  catalog: Catalog,
  limits = defaults,
) {
  const { id: productId, ...verified } = match(
    line.spokenText,
    line.productId,
    catalog.products,
    limits,
  );
  // A model default of 1 can still hide a spoken quantity it missed.
  const quantity =
    line.quantity === 1 && !line.quantityText?.trim() ? null : line.quantity;
  return {
    spokenText: line.spokenText,
    ...(catalog.english
      ? {
          recipientName:
            ("recipientName" in line && line.recipientName?.trim()) || null,
        }
      : {}),
    productId,
    quantity:
      quantity ??
      recoverQuantity(transcript, line.spokenText, line.quantityText) ??
      1,
    remarks: line.remarks?.trim() ? line.remarks : ar.notes.defaultRemarks,
    ...verified,
  };
}
export async function parseVoice(
  input: string | Blob,
  catalog: Catalog,
  providers: { transcriber: Transcriber; extractor: Extractor },
  limits = defaults,
  usage?: (tokens: number) => void,
) {
  let text;
  if (typeof input === "string") text = input;
  else {
    const result = await providers.transcriber.transcribe(input, catalog);
    usage?.(result.tokens);
    text = result.text;
  }
  const transcript = transcriptInput.parse(text);
  let raw: {
    customerText: string;
    customerId: string | null;
    lines: PictureLine[];
  };
  if (catalog.english && catalog.products.some((p) => p.kind === "SET")) {
    try {
      const result = await providers.extractor.extract(transcript, catalog);
      usage?.(result.tokens);
      raw = verifySelections(result.draft, catalog, limits);
      // A valid catalog ID alone is insufficient evidence for an extra
      // selection. Fall back to the transcript if the model invented words.
      let heard = normalize(transcript);
      const selectionText = result.draft.lines
        .map((l) => l.spokenText)
        .join(" ");
      const missedExclusion =
        /(?:من\s+غير|ما\s*عدا|بدون)/u.test(transcript) &&
        !/(?:من\s+غير|ما\s*عدا|بدون)/u.test(selectionText);
      const unsupported = result.draft.lines.some((l) => {
        const phrase = normalize(l.spokenText);
        const index = heard.indexOf(phrase);
        if (index < 0 || !phrase) return true;
        heard = heard.slice(index + phrase.length);
        return false;
      });
      if (!raw.lines.length || missedExclusion || unsupported) {
        raw = verifySelections(
          fallbackSelections(transcript, catalog, limits),
          catalog,
          limits,
        );
      }
    } catch {
      raw = verifySelections(
        fallbackSelections(transcript, catalog, limits),
        catalog,
        limits,
      );
    }
  } else {
    const result = await providers.extractor.extract(transcript, catalog);
    usage?.(result.tokens);
    const data = (catalog.english ? pictureExtraction : extraction).parse(
      result.draft,
    );
    raw = {
      ...data,
      lines: data.lines.map((line) =>
        verifyLine(line, transcript, catalog, limits),
      ),
    };
  }
  const { id: customerId, ...customer } = match(
    raw.customerText,
    raw.customerId,
    catalog.customers,
    limits,
  );
  const lines = raw.lines;
  return {
    transcript,
    draft: {
      customer: { customerId, spokenText: raw.customerText, ...customer },
      lines,
    },
  };
}
type Parsed = Awaited<ReturnType<typeof parseVoice>>;
export type VoiceResult = Parsed & {
  draft: { template?: import("@/generated/prisma/enums").NoteTemplate };
};
