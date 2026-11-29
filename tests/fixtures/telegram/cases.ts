import { match } from "../../../src/ai/matching";
import type { ParsedDraft, TextExtraction } from "../../../src/ai/text";
import { catalog } from "./catalog";
import realMessages from "./real-inputs.json" with { type: "json" };

type Item = [
  spokenText: string,
  productId: string | null,
  quantity: number | null,
  remarks?: string | null,
  isDestination?: boolean,
  level?: "YELLOW" | "RED",
];
type Fixture = {
  name: string;
  text: string;
  response: TextExtraction;
  expected: ParsedDraft;
  fallback: boolean;
};

const menon = ["مينون", "menon"] as const;
const palace = ["قصر الاناقة", "palace"] as const;
const missing = ["", null] as const;
const shell3 = ["ثلاثيه قشره", "shell-3", 2] satisfies Item;
const shell2 = ["ثنائيه قشره", "shell-2", 2] satisfies Item;
const tokyo = ["كرسي طوكيو", "tokyo", 7] satisfies Item;

function fixture(
  name: string,
  text: string,
  [customerText, customerId]: readonly [string, string | null],
  items: Item[],
  { multipleNotesDetected = false, fallback = true } = {},
): Fixture {
  const response: TextExtraction = {
    customerText,
    customerId,
    lines: items.map(
      ([
        spokenText,
        productId,
        quantity,
        remarks = null,
        isDestination = false,
      ]) => ({ spokenText, productId, quantity, remarks, isDestination }),
    ),
  };
  return {
    name,
    text,
    response,
    fallback,
    expected: {
      originalText: text,
      customer: {
        spokenText: customerText,
        id: customerId,
        candidates: match(customerText, null, catalog.customers).candidates,
        level: customerId ? "GREEN" : "RED",
      },
      lines: response.lines.map((line, i) => ({
        ...line,
        remarks: line.remarks ?? "استندر",
        candidates: match(line.spokenText, null, catalog.products).candidates,
        level: items[i][5] ?? (line.productId ? "GREEN" : "RED"),
      })),
      flags: {
        multipleNotesDetected,
        unknownWordsDetected:
          Boolean(customerText && !customerId) ||
          items.some((item) => !item[1]),
      },
    },
  };
}

function real(
  number: number,
  customer: Parameters<typeof fixture>[2],
  items: Item[],
) {
  return fixture(
    `real message ${number}`,
    realMessages[number - 1],
    customer,
    items,
    { fallback: false },
  );
}

export const fixtures = [
  fixture(
    "keeper example",
    "اذن مينون 2 ثلاثيه قشره\n2ثنائيه قشره\n4 ثلاثيه سدني\n2 ثنائيه سيدني\n7 كرسي طوكيو",
    menon,
    [
      shell3,
      shell2,
      ["ثلاثيه سدني", "sydney-3", 4],
      ["ثنائيه سيدني", "sydney-2", 2],
      tokyo,
    ],
  ),
  fixture(
    "Arabic-Indic digits",
    "إذن مينون ٢ ثلاثيه قشره، ٧ كرسي طوكيو",
    menon,
    [shell3, tokyo],
  ),
  fixture("Eastern Arabic digits", "اذن مينون\n۷كرسي طوكيو", menon, [tokyo]),
  fixture(
    "diacritics and tatweel",
    "إِذْن مِينُون ٢ ثُلاثيـة قِشرة",
    ["مِينُون", "menon"],
    [["ثُلاثيـة قِشرة", "shell-3", 2]],
  ),
  fixture("glued trailing digit", "اذن مينون\nكرسي طوكيو7", menon, [tokyo]),
  fixture("quantity after item", "اذن مينون، ثلاثيه قشره 2", menon, [shell3]),
  fixture(
    "English catalog alias",
    "اذن MENON، 2 ثلاثيه قشره",
    ["MENON", "menon"],
    [shell3],
  ),
  fixture("customer without trigger", "قصر الاناقة\n7 كرسي طوكيو", palace, [
    tokyo,
  ]),
  fixture("ASCII commas", "اذن مينون, 2 ثلاثيه قشره, 7 كرسي طوكيو", menon, [
    shell3,
    tokyo,
  ]),
  fixture(
    "standalone conjunction",
    "اذن مينون 2 ثلاثيه قشره و 7 كرسي طوكيو",
    menon,
    [shell3, tokyo],
  ),
  fixture(
    "conjunction before a number word",
    "اذن مينون 2 ثلاثيه قشره و سبعة كرسي طوكيو",
    menon,
    [shell3, tokyo],
  ),
  fixture(
    "conjunction attached to a quantity",
    "اذن مينون 2 ثلاثيه قشره و7 كرسي طوكيو",
    menon,
    [shell3, tokyo],
  ),
  fixture(
    "conjunction attached to a product",
    "اذن مينون 2 ثلاثيه قشره وكرسي طوكيو 7",
    menon,
    [shell3, tokyo],
  ),
  fixture("product starts with waw", "اذن مينون 2 وايتي", menon, [
    ["وايتي", "whitey", 2],
  ]),
  fixture("missing customer", "7 كرسي طوكيو", missing, [tokyo]),
  fixture("missing quantity", "اذن مينون\nكرسي طوكيو", menon, [
    ["كرسي طوكيو", "tokyo", null],
  ]),
  fixture(
    "unknown customer",
    "اذن مجهول 7 كرسي طوكيو",
    ["مجهول", null],
    [tokyo],
  ),
  fixture("unknown product", "اذن مينون 8 خزانه مرجان", menon, [
    ["خزانه مرجان", null, 8],
  ]),
  fixture("fuzzy spelling at yellow", "اذن مينون 7 كرسي طويوو", menon, [
    ["كرسي طويوو", "tokyo", 7, null, false, "YELLOW"],
  ]),
  fixture("hotel remark", "اذن مينون 7 كرسي طوكيو لفندق الكارما", menon, [
    ["كرسي طوكيو", "tokyo", 7, "لفندق الكارما", true],
  ]),
  fixture(
    "branch remark on separate line",
    "اذن مينون 7 كرسي طوكيو\nفرع المعادي",
    menon,
    [["كرسي طوكيو", "tokyo", 7, "فرع المعادي", true]],
  ),
  fixture(
    "two notes",
    "اذن مينون 7 كرسي طوكيو\nإذن قصر الاناقة 2 ثلاثيه قشره",
    menon,
    [tokyo],
    { multipleNotesDetected: true },
  ),
  fixture(
    "filler words",
    "لو سمحت ابعت اذن مينون 2 ثلاثيه قشره من فضلك",
    menon,
    [shell3],
  ),
  fixture("Egyptian number before item", "اذن مينون تلاتة كرسي طوكيو", menon, [
    ["كرسي طوكيو", "tokyo", 3],
  ]),
  fixture(
    "compound Egyptian number after item",
    "اذن مينون كرسي طوكيو واحد و عشرين",
    menon,
    [["كرسي طوكيو", "tokyo", 21]],
  ),
  fixture(
    "compound Egyptian number before item",
    "اذن مينون واحد وعشرين كرسي طوكيو",
    menon,
    [["كرسي طوكيو", "tokyo", 21]],
  ),
  fixture("model number with missing quantity", "اذن مينون كرسي 120", menon, [
    ["كرسي 120", "chair-120", null],
  ]),
  fixture("zero quantity", "اذن مينون ٠ كرسي طوكيو", menon, [
    ["كرسي طوكيو", "tokyo", 0],
  ]),
  fixture("negative quantity", "اذن مينون -٢ كرسي طوكيو", menon, [
    ["كرسي طوكيو", "tokyo", -2],
  ]),
  // The annotations describe completed notes. Omitted quantities stay open for confirmation in a draft.
  real(1, menon, [["ثلاثيه جولد", "gold-3", null]]),
  real(2, menon, [
    ["ثنائيه كونكورد", "concord-2", 3],
    ["ثلاثيه كونكورد", "concord-3", 2],
    ["ثلاثيه جولد", "gold-3", 2],
    ["ثنائيه جولد", "gold-2", 2],
    ["ركنه كونكورد", "concord-corner", null, "اتجاه شمال"],
    ["كرسي جولد", "gold-1", 2],
    ["كرسي كونكورد", "concord-1", 2],
  ]),
  real(3, menon, [
    ["ثلاثيه جولد", "gold-3", 6],
    ["ثنائيه جولد", "gold-2", 6],
    ["فوتي جولد", "gold-1", 2],
  ]),
  real(4, palace, [["طقم ميامي", "miami", 2]]),
  real(5, menon, [
    ["ثلاثيه سيدني", "sydney-3", null, "محمود عثمان"],
    ["ثنائية سيدني", "sydney-2", null, "محمود عثمان"],
    ["فوتيه سيدني", "sydney-1", null, "محمود عثمان"],
    ["ثلاثيه ستيلا", "stella-3", null],
    ["ثنائيه ستيلا", "stella-2", null],
    ["كرسي كارما", "karma", 12],
  ]),
  real(6, palace, [
    ["طقم ميامي", "miami", 2],
    ["كاميليا", "camellia", 6],
    ["وايتي", "whitey", 6],
    ["سركل", "circle", 6],
  ]),
  real(7, menon, [
    ["اوليفيا بني", "olivia-brown", 2],
    ["جالكسي", "galaxy", 2],
    ["ثونيه سيدني", "sydney-2", 2],
    ["ثلاثيه سيدني", "sydney-3", 2],
    ["كرسي كارما", "karma", 5],
    ["ركنه كونكورد", "concord-corner", null, "احمد فتحي عبد المنعم"],
    ["طقم سيدني", "sydney-set", null, "عبد الرحمن حسين حمدي"],
  ]),
  real(8, missing, [
    ["طقم كونكورد", "concord-set", null, "حسام سالم"],
    ["طقم كونكورد", "concord-set", null, "اسلام محمد اسماعيل"],
    ["ثنائيه ستيلا", "stella-2", null],
    ["ثلاثيه ستيلا", "stella-3", 2],
    ["ثلاثيه سدني", "sydney-3", null],
    ["كرسي ستيلا", "stella-1", null],
    ["سيركل بني فاتح", "circle-brown", 16],
  ]),
];
