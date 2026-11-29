import { describe, expect, it, vi } from "vitest";
import { FakeExtractor } from "@/ai/fakes";
import { parseIssueText, type TextExtraction } from "@/ai/text";
import { firstNote, normalizeIssueText } from "@/ai/text/rules";
import { openaiTextExtractor } from "@/ai/text/openai";
import { catalog } from "../fixtures/telegram/catalog";
import { fixtures } from "../fixtures/telegram/cases";

describe("issue text", () => {
  it.each(fixtures)(
    "verifies the fake extraction for $name",
    async (fixture) => {
      const normalized = normalizeIssueText(
        firstNote(fixture.text.trim()).text,
      );
      const extract = new FakeExtractor(
        new Map([[normalized, fixture.response]]),
      );
      const onFallback = vi.fn();
      const draft = await parseIssueText(fixture.text, {
        catalog,
        extractor: extract,
        onFallback,
      });
      expect(onFallback).not.toHaveBeenCalled();
      expect(draft).toEqual(fixture.expected);
    },
  );

  it.each(fixtures.filter((fixture) => fixture.fallback))(
    "parses $name without a provider",
    async (fixture) => {
      expect(await parseIssueText(fixture.text, { catalog })).toEqual(
        fixture.expected,
      );
    },
  );

  it("normalizes the model input and keeps the original", async () => {
    const original = "إِذن مِينُون\n۲ثنائيـة قشرۃ";
    const extractor = {
      extract: vi.fn(async () => ({ draft: fixtures[0].response, tokens: 0 })),
    };
    const draft = await parseIssueText(original, { catalog, extractor });
    expect(extractor.extract).toHaveBeenCalledWith(
      "اذن مينون\n2 ثنائيه قشره",
      catalog,
      expect.objectContaining({
        hints: expect.objectContaining({ customerId: "menon" }),
      }),
    );
    expect(draft.originalText).toBe(original);
  });

  it("rejects unknown IDs despite exact names and applies the supplied thresholds", async () => {
    const text = "اذن مينون 7 كرسي طويوو";
    const raw: TextExtraction = {
      customerId: "invented",
      customerText: "مينون",
      lines: [
        {
          spokenText: "كرسي طويوو",
          productId: "tokyo",
          quantity: 7,
          remarks: null,
          isDestination: false,
        },
      ],
    };
    const extractor = new FakeExtractor(new Map([[text, raw]]));
    const draft = await parseIssueText(text, {
      catalog,
      extractor,
      limits: { green: 0.98, yellow: 0.82 },
    });
    expect(draft.customer).toMatchObject({ id: null, level: "RED" });
    expect(draft.customer.candidates[0]).toMatchObject({
      id: "menon",
      score: 1,
    });
    expect(draft.lines[0]).toMatchObject({ productId: null, level: "RED" });
    expect(draft.lines[0].candidates).toHaveLength(3);
    expect(draft.flags.unknownWordsDetected).toBe(true);
    raw.lines[0] = {
      ...raw.lines[0],
      spokenText: "كرسي طوكيو",
      productId: "invented",
    };
    expect(
      (await parseIssueText(text, { catalog, extractor })).lines[0],
    ).toMatchObject({
      productId: null,
      level: "RED",
      candidates: expect.arrayContaining([
        expect.objectContaining({ id: "tokyo", score: 1 }),
      ]),
    });
  });

  it("uses the rule-based draft on failure, invalid output or timeout", async () => {
    const { text, expected } = fixtures[0];
    const onFallback = vi.fn();
    const failed = new FakeExtractor<TextExtraction>(new Map());
    const invalid = new FakeExtractor(
      new Map([
        [normalizeIssueText(text), { ...fixtures[0].response, lines: null }],
      ]),
    );
    let signal: AbortSignal | undefined;
    const stalled = {
      extract: (
        _text: string,
        _catalog: typeof catalog,
        options?: { signal: AbortSignal },
      ) => {
        signal = options?.signal;
        return new Promise<never>(() => {});
      },
    };
    for (const extractor of [
      failed,
      invalid as unknown as FakeExtractor<TextExtraction>,
      stalled,
    ]) {
      expect(
        await parseIssueText(text, {
          catalog,
          extractor,
          timeoutMs: 10,
          onFallback,
        }),
      ).toEqual(expected);
    }
    expect(signal?.aborted).toBe(true);
    expect(onFallback).toHaveBeenCalledTimes(3);
  });

  it("sends text and catalog allowlists with a strict schema to OpenAI", async () => {
    const { text, response, expected } = fixtures[0];
    const fetch = vi.fn<typeof globalThis.fetch>().mockResolvedValue(
      new Response(
        JSON.stringify({
          choices: [{ message: { content: JSON.stringify(response) } }],
        }),
      ),
    );
    vi.stubEnv("OPENAI_API_KEY", "test-key");
    vi.stubGlobal("fetch", fetch);
    try {
      expect(
        await parseIssueText(text, { catalog, extractor: openaiTextExtractor }),
      ).toEqual(expected);
      expect(fetch).toHaveBeenCalledTimes(1);
      const [[url, init]] = fetch.mock.calls;
      expect(url).toBe("https://api.openai.com/v1/chat/completions");
      const body = JSON.parse(String(init?.body));
      expect(JSON.parse(body.messages[1].content)).toMatchObject({
        text: normalizeIssueText(text),
        ...catalog,
      });
      expect(body.response_format.json_schema).toMatchObject({
        strict: true,
        schema: {
          properties: {
            customerId: {
              anyOf: [
                { enum: catalog.customers.map(({ id }) => id) },
                { type: "null" },
              ],
            },
          },
        },
      });
    } finally {
      vi.unstubAllEnvs();
      vi.unstubAllGlobals();
    }
  });
});
