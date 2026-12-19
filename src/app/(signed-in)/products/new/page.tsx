import Link from "@/app/brand/pending-link";
import { imageStore } from "@/server/images";
import { noteCatalog } from "@/server/notes";
import { CatalogForm } from "@/app/catalog-forms";
import { guard } from "@/server/session";
import { ar } from "@/lib/i18n";
export default async function NewProduct({
  searchParams,
}: {
  searchParams: Promise<{ name?: string | string[] }>;
}) {
  const actor = await guard("product.add");
  const { products, customers } = await noteCatalog(actor);
  const { name } = await searchParams;
  return (
    <main className="desk narrow">
      <Link href="/workspace">{ar.back}</Link>
      <header>
        <h1>{ar.addProduct}</h1>
      </header>
      <CatalogForm
        customers={customers}
        entity="product"
        available={!!imageStore()}
        existing={products.filter((p) => p.active)}
        initialName={typeof name === "string" ? name.slice(0, 180) : undefined}
      />
    </main>
  );
}
