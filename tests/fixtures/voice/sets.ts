import type { Catalog, Entry } from "../../../src/ai/contracts";
export const berlin = [
  ["Right Arm Module", "ذراع يمين"],
  ["Center Armless Module 90cm", "وسط تسعين"],
  ["Center Armless Module 180cm", "وسط مية وتمانين"],
  ["Corner Wedge Module", "زاوية"],
  ["Chaise Module", "شازلونج"],
  ["Chair", "كرسي"],
  ["Ottoman", "اوتومان"],
] as const;
export function setCatalog(): Catalog {
  const pieces = berlin.map(([nameEn, nameAr], i) => ({
    id: String(i),
    nameAr,
    nameEn,
    aliases: [nameAr],
    kind: "PIECE" as const,
  }));
  function set(
    id: string,
    nameEn: string,
    aliases: string[],
    items: Entry[],
  ): Entry {
    return {
      id,
      nameEn,
      aliases,
      nameAr: aliases[0],
      kind: "SET",
      components: items.map((p) => ({
        quantity: 1,
        piece: { ...p, active: true },
      })),
    };
  }
  return {
    english: true,
    customers: [],
    products: [
      ...pieces,
      {
        id: "7",
        nameAr: "مارلي",
        nameEn: "Marley",
        aliases: [],
        kind: "PIECE",
      },
      set(
        "B",
        "New Berlin Corner Set",
        ["ركنة نيو برلين", "ركنة برلين", "نيو برلين"],
        pieces,
      ),
      set("R", "Rome", ["ركنة روما", "روما"], [pieces[5], pieces[3]]),
    ],
  };
}
function example(
  transcript: string,
  ids = "0123456",
  quantity = 1,
  recipientName: string | null = null,
  level = "GREEN",
  origins = "",
) {
  return {
    transcript,
    lines: [...ids].map((productId, i) => ({
      productId,
      quantity,
      recipientName,
      level,
      sourceSetId: origins[i] || (productId === "7" ? undefined : "B"),
    })),
  };
}
export const setCases = [
  example("اذن ركنة نيو برلين"),
  example("اذن بشازلونج ركنة برلين وكرسي برلين", "45"),
  example("اذن 2 ركنة برلين", undefined, 2),
  example("ركنة برلين من غير الاوتومان", "012345"),
  example("ركنة برلين بدون كرسي", "012346"),
  example("ركنة برلين ما عدا الشازلونج", "012356"),
  example(
    "اذن ركنة برلين وركنة روما",
    "012345653",
    1,
    null,
    "GREEN",
    "BBBBBBBRR",
  ),
  example("شازلونج وشازلونج", "44"),
  example("كرسي", "5", 1, null, "YELLOW"),
  example("ركنة برلين باسم أحمد علي", undefined, 1, "أحمد علي"),
  example("مارلي وركنة برلين", "70123456"),
  example("ركنه نيو برلن"),
  example("بالشازلونج", "4"),
  example("للشازلونج", "4"),
  example("والشازلونج", "4"),
  example("الشازلونج", "4"),
  example("بركنة برلين"),
  example("نيو برلين"),
  example("اذن صرف ٣ ركنة برلين", undefined, 3),
  example("اتنين ركنة برلين", undefined, 2),
  example("تلاتة شازلونج", "4", 3),
  example("اوتومان ركنة برلين", "6"),
  example("ركنة برلين شازلونج", "4"),
  example("ركنة برلين للعميل منى", undefined, 1, "منى"),
  example("ركنة برلين - سارة", undefined, 1, "سارة"),
  example("ركنة برلين وشازلونج", "01234564"),
  example("ركنة برلين، مارلي", "01234567"),
  example("ركنة برلين شازلونج وكرسي", "45"),
  example("وسط مية وتمانين", "2"),
  example("New Berlin Corner Set"),
  example("كرسي روما", "5", 1, null, "GREEN", "R"),
  example("ركنة برلين بدون الكرسي والاوتومان", "01234"),
];
