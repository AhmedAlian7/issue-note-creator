import { line } from "../voice/picture";
export const textCases = [
  {
    transcript: "CARPITURE\nMonaco ٢ - أحمد علي\n3 Marley - مريم",
    lines: [line("monaco", 2, "أحمد علي"), line("marley", 3, "مريم")],
  },
  {
    transcript: "موناكو -   منى   حسن  ",
    lines: [line("monaco", 1, "منى   حسن")],
  },
  {
    transcript: "١٢ كنبة Marley للعميل علي ٣",
    lines: [line("marley", 12, "علي ٣")],
  },
  { transcript: "Marley 4 باسم مي", lines: [line("marley", 4, "مي")] },
  {
    transcript: "ركنة كوين ٦ – رنا محمود",
    lines: [line("queen", 6, "رنا محمود")],
  },
  {
    transcript: "موناكو ١٢، صنف غريب ١١",
    lines: [line("monaco", 12), line(null, 11)],
  },
  { transcript: "كرسي مجهول - محمد", lines: [line(null, 1, "محمد")] },
  { transcript: "مارلي ٧ ل محمود", lines: [line("marley", 7, "محمود")] },
  {
    transcript: "٢ MONACO - كريم",
    switchBack: true,
    lines: [line("monaco", 2, "كريم")],
  },
  {
    transcript: "٤ مارلي باسم سلمى\nموناكو ل عمرو",
    lines: [line("marley", 4, "سلمى"), line("monaco", 1, "عمرو")],
  },
  {
    transcript:
      "موناكو ١ - أحمد\nمارلي ٢\n٣ كوين\nموناكو ٤\nمارلي ٥\n٦ موناكو\n٧ كوين\nمارلي ٨ باسم نبيل",
    lines: [
      line("monaco", 1, "أحمد"),
      line("marley", 2),
      line("queen", 3),
      line("monaco", 4),
      line("marley", 5),
      line("monaco", 6),
      line("queen", 7),
      line("marley", 8, "نبيل"),
    ],
  },
];
