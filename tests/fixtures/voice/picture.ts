import type { Catalog } from "../../../src/ai/contracts";
export const catalog: Catalog = {
  english: true,
  customers: [{ id: "c", nameAr: "CARPITURE", aliases: ["كاربيتشر"] }],
  products: [
    {
      id: "monaco",
      nameAr: "موناكو",
      nameEn: "Monaco",
      aliases: ["موناكو", "فوتيه موناكو", "فوتيه Monaco"],
    },
    {
      id: "marley",
      nameAr: "مارلي",
      nameEn: "Marley",
      aliases: ["مارلي", "كنبة مارلي", "كنبة Marley"],
    },
    {
      id: "queen",
      nameAr: "ركنة كوين",
      nameEn: "Queen Corner",
      aliases: ["ركنة كوين", "كوين"],
    },
  ],
};
export function line(
  productId: string | null,
  quantity = 1,
  recipientName: string | null = null,
) {
  return { productId, quantity, recipientName };
}
export const voiceCases = [
  {
    transcript: "كاربيتشر اتنين موناكو باسم منى، مارلي ٣ للعميل أحمد",
    lines: [line("monaco", 2, "منى"), line("marley", 3, "أحمد")],
  },
  {
    transcript: "فوتيه موناكو خمسة لأحمد سمير",
    lines: [line("monaco", 5, "أحمد سمير")],
  },
  { transcript: "تلاتة كنبة مارلي ل هدى", lines: [line("marley", 3, "هدى")] },
  { transcript: "اتناشر ركنة كوين", lines: [line("queen", 12)] },
  {
    transcript: "مارلي باسم عبد الرحمن",
    lines: [line("marley", 1, "عبد الرحمن")],
  },
  { transcript: "اتنين حاجة مجهولة للعميل عمر", lines: [line(null, 2, "عمر")] },
  {
    transcript: "موناكو عشرة، مارلي سبعة",
    lines: [line("monaco", 10), line("marley", 7)],
  },
  {
    transcript: "فوتيه Monaco اتنين باسم آية",
    lines: [line("monaco", 2, "آية")],
  },
  {
    transcript: "عشرين مارلي للعميل طارق علي",
    lines: [line("marley", 20, "طارق علي")],
  },
  { transcript: "كوين واحدة لمدام ندى", lines: [line("queen", 1, "مدام ندى")] },
  {
    transcript: "أربعة موناكو، تمانية مارلي باسم بسمة",
    lines: [line("monaco", 4), line("marley", 8, "بسمة")],
  },
];
