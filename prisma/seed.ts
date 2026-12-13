import "dotenv/config";
import { db } from "../src/server/db";
import { audit } from "../src/server/audit";

import { products, customers as arabicCustomers } from "./arabic-seed";
const customers = [...arabicCustomers, "CARPITURE"];
// Placeholder Egyptian spoken names for keeper review before the pilot.
const englishProducts = [
  ["New Berlin – Right Arm Module", "نيو برلين ذراع يمين"],
  ["New Berlin – Center Armless Module 90cm", "نيو برلين وسط بدون ذراع تسعين"],
  [
    "New Berlin – Center Armless Module 180cm",
    "نيو برلين وسط بدون ذراع مية وتمانين",
  ],
  ["New Berlin – Corner Wedge Module", "نيو برلين زاوية"],
  ["New Berlin – Chaise Module", "نيو برلين شازلونج"],
  ["New Berlin Chair", "فوتيه نيو برلين"],
  ["New Berlin – Ottoman", "بوف نيو برلين"],
  ["Monaco Chair", "فوتيه موناكو"],
  ["Monaco 2-Seater Sofa", "ثنائية موناكو"],
  ["Monaco 3-Seater Sofa", "ثلاثية موناكو"],
  ["Marley Sofa Bed", "كنبة سرير مارلي"],
  ["Queen Corner – Right", "ركنة كوين يمين"],
];
const accounts = [
  { name: "Ayman", role: "OWNER", username: "ayman" },
  { name: "Ahmed", role: "ADMIN", username: "ahmed" },
  { name: "محمود الدسوقي- أمين مخزن", role: "KEEPER", username: "mahmoud" },
] as const;
const seedId = (group: number, i: number) =>
  `00000000-0000-4000-800${group}-${String(i + 1).padStart(12, "0")}`;

try {
  await db.$transaction(
    async (tx) => {
      for (const account of accounts) {
        if (await tx.user.findUnique({ where: { username: account.username } }))
          continue;
        const user = await tx.user.create({
          data: account,
        });
        await audit(tx, null, "seed.create", "User", user.id, undefined, user);
      }
      for (const [i, nameAr] of products.entries()) {
        const id = seedId(1, i);
        if (await tx.product.findUnique({ where: { id } })) continue;
        const row = await tx.product.create({ data: { id, nameAr } });
        await audit(tx, null, "seed.create", "Product", id, undefined, row);
      }
      for (const [i, [nameEn, spoken]] of englishProducts.entries()) {
        const id = seedId(3, i);
        if (await tx.product.findUnique({ where: { id } })) continue;
        const row = await tx.product.create({
          data: {
            id,
            nameAr: spoken,
            nameEn,
            aliases: [spoken],
            catalog: "ENGLISH_PICTURE",
            needsReview: true,
            needsPicture: true,
          },
        });
        await audit(tx, null, "seed.create", "Product", id, undefined, row);
      }
      for (const [i, nameAr] of customers.entries()) {
        const id = seedId(2, i);
        if (await tx.customer.findUnique({ where: { id } })) continue;
        const row = await tx.customer.create({
          data: {
            id,
            nameAr,
            aliases: i === 0 ? ["MENON", "مينون"] : ["كاربيتشر"],
            defaultTemplate:
              nameAr === "CARPITURE" ? "ENGLISH_PICTURE" : "ARABIC_STANDARD",
          },
        });
        await audit(tx, null, "seed.create", "Customer", id, undefined, row);
      }
    },
    { timeout: 30000 },
  );
} finally {
  await db.$disconnect();
}
