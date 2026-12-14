import { guard } from "@/server/session";
import { imageStore } from "@/server/images";
import { listCatalog } from "@/server/catalog-list";
import { ar } from "@/lib/i18n";
import Link from "@/app/brand/pending-link";
import { Bulk } from "./bulk";
export default async function Pictures() {
  const actor = await guard("product.manage");
  const rows = await listCatalog(actor, "product", "", "ENGLISH_PICTURE");
  const products = rows.flatMap((p) =>
    "nameEn" in p && p.nameEn && p.kind === "PIECE"
      ? [
          {
            id: p.id,
            nameEn: p.nameEn,
            printedNames: rows.flatMap((s) =>
              "components" in s &&
              s.active &&
              s.components.some((c) => c.pieceId === p.id)
                ? [s.nameEn + " – " + p.nameEn]
                : [],
            ),
            pictureFileName: p.pictureFileName,
            count: p.images.length,
          },
        ]
      : [],
  );
  return (
    <main className="desk management-desk">
      <header className="management-header">
        <h1>{ar.images.bulk}</h1>
        <Link
          className="shortcut-link"
          href="/admin/products?catalog=ENGLISH_PICTURE"
        >
          {ar.products}
        </Link>
      </header>
      <Bulk products={products} available={!!imageStore()} />
    </main>
  );
}
