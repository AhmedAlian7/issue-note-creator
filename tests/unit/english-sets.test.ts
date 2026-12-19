import { it, expect } from "vitest";
import { setCases, setCatalog } from "../fixtures/voice/sets";
import { parseVoice } from "@/ai/pipeline";
import { fixtureProviders } from "@/ai/fixture-provider";
import { verifySelections, fallbackSelections } from "@/ai/set-selection";
import { formatItemText } from "@/lib/item-text";
import { expandSet } from "@/lib/product-sets";
it("keeps the preferred set row only for a complete picture set", () => {
  const catalog = setCatalog();
  catalog.products.find((p) => p.id === "B")!.singleLineSet = true;
  const parse = (text: string) =>
    verifySelections(fallbackSelections(text, catalog), catalog).lines;
  expect(parse("اذن 2 ركنة برلين")).toMatchObject([
    { productId: "B", quantity: 2, level: "GREEN" },
  ]);
  expect(parse("ركنة برلين من غير الاوتومان").map((l) => l.productId)).toEqual([
    "0",
    "1",
    "2",
    "3",
    "4",
    "5",
  ]);
  expect(
    parse("اذن بشازلونج ركنة برلين وكرسي برلين").map((l) => l.productId),
  ).toEqual(["4", "5"]);
});
it.each(setCases)("resolves $transcript", async ({ transcript, lines }) => {
  const catalog = setCatalog();
  const fake = fixtureProviders(catalog);
  for (const extractor of [
    fake.extractor,
    {
      async extract(): Promise<never> {
        throw Error("offline");
      },
    },
  ]) {
    const { draft } = await parseVoice(transcript, catalog, {
      ...fake,
      extractor,
    });
    expect(
      draft.lines.map(
        ({ productId, quantity, recipientName, level, sourceSetId }) => ({
          productId,
          quantity,
          recipientName,
          level,
          sourceSetId,
        }),
      ),
    ).toEqual(lines);
  }
});
it("checks selection IDs and offers set-qualified alternatives", () => {
  const c = setCatalog();
  const raw = fallbackSelections("كرسي", c);
  const line = verifySelections(raw, c).lines[0];
  expect(line.candidates.slice(0, 2).map((p) => p.nameAr)).toEqual([
    "New Berlin Corner Set – Chair",
    "Rome – Chair",
  ]);
  raw.lines[0].productId = "invented";
  expect(() => verifySelections(raw, c)).toThrow();
  c.products.push({
    id: "other",
    nameAr: "شازلونج",
    nameEn: "Standalone",
    aliases: [],
  });
  expect(
    verifySelections(fallbackSelections("شازلونج", c), c).lines[0].level,
  ).toBe("YELLOW");
});
it("expands from defaults only for whole sets and formats snapshot names", () => {
  const components = setCatalog().products.find(
    (p) => p.id === "B",
  )!.components!;
  components[0].quantity = 3;
  expect(expandSet(components, 2)?.[0].quantity).toBe(6);
  expect(expandSet(components, 2, { include: ["0"] })?.[0].quantity).toBe(2);
  expect(formatItemText("Berlin", "Chair", "منى")).toBe(
    "Berlin – Chair –\nمنى",
  );
  expect(formatItemText("Berlin", null, null)).toBe("Berlin");
});

it("checks a model's combined selection against each piece in the named set", async () => {
  const catalog = setCatalog();
  const spokenText = "بشازلونج ركنة برلين وكرسي برلين";
  const request = fallbackSelections(spokenText, catalog);
  request.lines = [
    { ...request.lines[0], spokenText, componentIds: ["4", "5"] },
  ];
  const { draft } = await parseVoice(spokenText, catalog, {
    ...fixtureProviders(catalog),
    extractor: {
      async extract() {
        return { draft: request, tokens: 1 };
      },
    },
  });
  expect(draft.lines.map((line) => line.productId)).toEqual(["4", "5"]);
  expect(draft.lines[0].setGroupId).toBeTruthy();
  expect(draft.lines[1].setGroupId).toEqual(draft.lines[0].setGroupId);
  request.lines[0].componentIds = ["7"];
  expect(() => verifySelections(request, catalog)).toThrow();
});
