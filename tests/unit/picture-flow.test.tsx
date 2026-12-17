import { summarize } from "@/server/reports/aggregate";
import { csv, workbook } from "@/server/reports/export";
import { emailHtml } from "@/server/reports/email";
import ExcelJS from "exceljs";
import { it, expect, vi, afterEach } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { catalog, voiceCases } from "../fixtures/voice/picture";
import { textCases } from "../fixtures/text/picture";
import { parseVoice } from "@/ai/pipeline";
import { fixtureProviders } from "@/ai/fixture-provider";
import { match } from "@/ai/matching";
import { groqExtractor } from "@/ai/groq";
import {
  fromSpeech,
  switchTemplate,
} from "@/app/(signed-in)/voice/review-model";
import { NoteLine } from "@/app/(signed-in)/notes/note-line";
import { ar } from "@/lib/i18n";
import { changeCatalog } from "@/server/catalog";
import { loadAiContext } from "@/server/ai-catalog";
import { learnAlias } from "@/server/voice-alias";
import { db } from "@/server/db";
import { missingProducts } from "@/server/images";
import { previewNote } from "@/server/notes";
import * as counter from "@/server/counter";
import { templates } from "@/pdf/templates";
const en = "ENGLISH_PICTURE",
  arabic = "ARABIC_STANDARD";
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});
it.each([...voiceCases, ...textCases])(
  "picture input $transcript",
  async (example) => {
    const result = await parseVoice(
      example.transcript,
      catalog,
      fixtureProviders(catalog),
    );
    expect(result.draft.lines).toMatchObject(example.lines);
    if ("switchBack" in example && example.switchBack) {
      const draft = { ...fromSpeech(result), template: en } as const;
      const switched = switchTemplate(draft, arabic);
      expect(switched.lines).toEqual(draft.lines);
      expect(switchTemplate(switched, en).lines[0]).toMatchObject({
        level: "GREEN",
        ...example.lines[0],
      });
    }
  },
);
it("retains manually resolved aliases on design changes", () => {
  const switched = switchTemplate(
    {
      customerId: "c",
      template: en,
      lines: [
        {
          key: "k",
          level: "GREEN",
          spokenText: "موناكو",
          productId: "monaco",
          quantity: 4,
          recipientName: "أحمد",
          remarks: "",
          redRemark: false,
        },
      ],
    },
    arabic,
  );
  expect(switched.lines[0]).toMatchObject({
    productId: "monaco",
    level: "GREEN",
    quantity: 4,
    recipientName: "أحمد",
  });
  expect(switchTemplate(switched, en).lines[0].productId).toBe("monaco");
  expect(match("Monaco", undefined, catalog.products)).toMatchObject({
    id: "monaco",
    level: "GREEN",
  });
  expect(match("Monaco", "unknown", catalog.products).level).toBe("RED");
});
it("sends print names and aliases and trims only the recipient's edges", async () => {
  vi.stubEnv("GROQ_API_KEY", "test");
  vi.stubEnv("PARSE_MODEL", "test");
  const content = JSON.stringify({
    customerText: "",
    customerId: null,
    lines: [
      {
        spokenText: "Monaco",
        productId: "monaco",
        quantity: 2,
        quantityText: "اتنين",
        confidence: 1,
        remarks: null,
        recipientName: "  مُنى  علي  ",
      },
    ],
  });
  const fetcher = vi.fn<typeof fetch>(async () =>
    Response.json({ choices: [{ message: { content } }] }),
  );
  vi.stubGlobal("fetch", fetcher);
  const { draft } = await parseVoice("اتنين Monaco - مُنى  علي", catalog, {
    ...fixtureProviders(catalog),
    extractor: groqExtractor,
  });
  expect(draft.lines[0].recipientName).toBe("مُنى  علي");
  const body = JSON.parse(String(fetcher.mock.calls[0][1]?.body));
  expect(JSON.parse(body.messages[1].content).products[0]).toEqual({
    id: "monaco",
    nameEn: "Monaco",
    aliases: catalog.products[0].aliases,
  });
});
it.each(["GREEN", "RED", "YELLOW"] as const)(
  "renders a %s picture card",
  (level) => {
    const noop = () => {};
    const html = renderToStaticMarkup(
      <NoteLine
        english
        name={level === "RED" ? undefined : "Monaco"}
        thumbnail={level === "GREEN" ? "/thumb.png" : undefined}
        index={0}
        length={1}
        onChange={noop}
        onRemove={noop}
        onEdit={noop}
        onMatch={noop}
        onCreate={noop}
        onMove={noop}
        line={{
          key: "a",
          quantity: 1,
          level,
          spokenText: "موناكو",
          recipientName: "منى",
          productId: level === "RED" ? null : "m",
          redRemark: false,
          remarks: "",
          candidates: [{ id: "m", nameAr: "Monaco", score: 0.8 }],
        }}
      />,
    );
    for (const value of [
      ar.pictureNote.recipient,
      "منى",
      "stepper",
      level === "GREEN" ? "/thumb.png" : "stepper",
      level === "RED"
        ? ar.voice.add
        : level === "YELLOW"
          ? ar.flow.yellow
          : ar.flow.green,
    ])
      expect(html).toContain(value);
  },
);
it("creates the flagged product in the shared catalog and previews without issuing", async () => {
  const keeper = await db.user.create({
    data: { role: "KEEPER", username: "preview_keeper", name: "Keeper" },
  });
  const owner = await db.user.create({
    data: { role: "OWNER", username: "preview_owner", name: "Owner" },
  });
  const customer = await db.customer.create({
    data: { nameAr: "Preview", defaultTemplate: en },
  });
  const other = await db.customer.create({
    data: { nameAr: "Standard preview" },
  });
  const productId = await changeCatalog(keeper, {
    kind: "product",
    fields: {
      displayName: "New Table",
      aliases: ["ترابيزة جديدة"],
      category: null,
    },
  });
  expect(
    await db.product.findUnique({ where: { id: productId } }),
  ).toMatchObject({
    displayName: "New Table",
    needsReview: true,
    aliases: ["ترابيزة جديدة"],
  });
  expect(await missingProducts(owner)).toContainEqual({
    id: productId,
    displayName: "New Table",
  });

  expect(await learnAlias(keeper, "product", productId, "إضافي")).toContain(
    "اضافي",
  );
  const context = await loadAiContext(db, en);
  expect(context.catalog.customers.map((c) => c.id)).toContain(customer.id);
  expect(context.catalog.customers.map((c) => c.id)).toContain(other.id);
  const render = vi
    .spyOn(templates.ENGLISH_PICTURE, "render")
    .mockResolvedValue(Buffer.from("preview"));
  const allocate = vi.spyOn(counter, "allocateNumber");
  await previewNote(keeper, {
    template: en,
    customerId: customer.id,
    lines: [{ productId, quantity: 2, recipientName: " منى " }],
  });
  expect(render).toHaveBeenCalledWith(
    expect.objectContaining({
      number: "0000",
      lines: [
        {
          quantity: 2,
          productNameEn: "New Table",
          recipientName: "منى",
          pictures: [],
        },
      ],
    }),
  );
  expect(allocate).not.toHaveBeenCalled();
  expect(await db.issueNote.count({ where: { createdById: keeper.id } })).toBe(
    0,
  );
});
it("splits every report and exports each recipient beside their product", async () => {
  const range = { from: "2026-10-10", to: "2026-10-10" };
  const note = {
    id: "n",
    number: 3,
    date: new Date(range.from),
    customer: { id: "c", nameAr: "Buyer" },
    status: "CONFIRMED",
    successor: null,
    lines: [
      { product: { id: "a", nameAr: "كرسي" }, quantity: 2, remarks: null },
    ],
  };
  const summary = summarize(
    range,
    [
      note,
      {
        ...note,
        id: "e",
        template: en,
        lines: ["منى", "عمرو"].map((recipientName) => ({
          quantity: 3,
          product: { id: "e", nameAr: "Monaco" },
          remarks: null,
          recipientName,
        })),
      },
    ],
    [],
  );
  expect(summary.top).toMatchObject([
    { name: "Monaco", notes: 1, units: 6 },
    { name: "كرسي", notes: 1, units: 2 },
  ]);
  vi.stubEnv("APP_BASE_URL", "https://example.test");
  const report = {
    ...summary,
    previous: { range, total: 0, units: 0 },
    delta: { total: 2, units: 8 },
  };
  for (const type of ["daily", "weekly", "monthly"] as const) {
    const html = emailHtml(type, report);
    for (const label of Object.values(ar.templates))
      expect(html).not.toContain(ar.reports.top + " · " + label);
  }
  expect(csv(report)).toContain('"Monaco","","منى"');
  const book = new ExcelJS.Workbook();
  await book.xlsx.load(new Uint8Array(await workbook(report)).buffer);
  expect(book.getWorksheet(ar.reports.notes)?.getRow(4).values).toEqual(
    expect.arrayContaining(["Monaco", "عمرو"]),
  );
});
