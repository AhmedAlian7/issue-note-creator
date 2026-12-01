import { describe, expect, it, vi } from "vitest";
import { FakeExtractor } from "@/ai/fakes";
import { parseIssueText, type TextExtraction } from "@/ai/text";
import {
  firstNote,
  looksLikeIssueNote,
  normalizeIssueText,
} from "@/ai/text/rules";
import { groqTextExtractor } from "@/ai/text/groq";
import { directAnswer } from "@/server/telegram/engine/answers";
import { initialSession } from "@/server/telegram/engine/model";
import { catalog } from "../fixtures/telegram/catalog";
import { fixtures } from "../fixtures/telegram/cases";

describe("issue text", () => {
  it.each([
    ["1.5م", 1.5],
    ["١٫٥ متر", 1.5],
    ["٣ / ٤م", 0.75],
    [".5م", 0.5],
    ["1/0م", null],
  ])(
    "reads %s after the quantity label without consuming the model number",
    async (amount, quantity) => {
      const text = `قماش A7 ابيض الكمية ${amount}`;
      const draft = await parseIssueText(text, {
        catalog: {
          ...catalog,
          products: [{ id: "fabric", nameAr: "قماش A7 ابيض", aliases: [] }],
        },
      });
      expect(draft.lines).toEqual([
        expect.objectContaining({ quantity, productId: "fabric" }),
      ]);
      if (quantity !== null) expect(looksLikeIssueNote(text)).toBe(true);
    },
  );

  it("reads a decimal reply separately from a numbered fraction reply", () => {
    const session = initialSession();
    session.questions.push({
      id: "quantity",
      kind: "quantity",
      note: 0,
      line: 0,
      phrase: "قماش A7 ابيض",
      choices: [],
      search: false,
    });
    expect(directAnswer(session, "1.5")).toMatchObject([{ quantity: 1.5 }]);
    expect(directAnswer(session, "١. ٣/٤")).toMatchObject([{ quantity: 0.75 }]);
  });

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

  it("sends text and catalog allowlists with a strict schema to Groq", async () => {
    const { text, response, expected } = fixtures[0];
    const fetch = vi.fn<typeof globalThis.fetch>().mockResolvedValue(
      new Response(
        JSON.stringify({
          choices: [{ message: { content: JSON.stringify(response) } }],
        }),
      ),
    );
    vi.stubEnv("GROQ_API_KEY", "test-key");
    vi.stubEnv("PARSE_MODEL", "openai/gpt-oss-120b");
    vi.stubGlobal("fetch", fetch);
    try {
      expect(
        await parseIssueText(text, { catalog, extractor: groqTextExtractor }),
      ).toEqual(expected);
      expect(fetch).toHaveBeenCalledTimes(1);
      const [[url, init]] = fetch.mock.calls;
      expect(url).toBe("https://api.groq.com/openai/v1/chat/completions");
      expect(new Headers(init?.headers).get("Authorization")).toBe(
        "Bearer test-key",
      );
      const body = JSON.parse(String(init?.body));
      expect(body.model).toBe("openai/gpt-oss-120b");
      expect(JSON.parse(body.messages[1].content)).toMatchObject({
        text: normalizeIssueText(text),
        ...catalog,
      });
      expect(body.response_format.json_schema).toMatchObject({
        strict: true,
        schema: {
          properties: {
            customerId: {
              type: ["string", "null"],
              enum: [...catalog.customers.map(({ id }) => id), null],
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
