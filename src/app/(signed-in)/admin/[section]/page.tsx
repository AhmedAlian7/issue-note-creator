import { pictures, imageStore, missingProducts } from "@/server/images";
import Link from "@/app/brand/pending-link";
import { notFound } from "next/navigation";
import { noteTemplate } from "@/lib/inputs";
import { z } from "zod";
import { SearchForm } from "@/app/brand/search-form";
import { ar } from "@/lib/i18n";
import { filterCatalog, listCatalog } from "@/server/catalog-list";
import { guard } from "@/server/session";
import { allowed } from "@/server/permissions";
import { CatalogForm, EditCatalogRow, StateButton } from "@/app/catalog-forms";
const sections = {
  products: ["product", "product.manage", "addProduct"],
  customers: ["customer", "customer.manage", "addCustomer"],
  users: ["user", "user.screen", "addUser"],
} as const;
export default async function Catalog({
  params,
  searchParams,
}: {
  params: Promise<{ section: string }>;
  searchParams: Promise<{ catalog?: string | string[]; q?: string | string[] }>;
}) {
  const path = z
    .enum(["products", "customers", "users"])
    .safeParse((await params).section);
  if (!path.success) notFound();
  const section = path.data;
  const [entity, action, add] = sections[section];
  const actor = await guard(action);
  const query = z
    .string()
    .trim()
    .max(180)
    .optional()
    .safeParse((await searchParams).q);
  const selected = noteTemplate
    .default("ARABIC_STANDARD")
    .safeParse((await searchParams).catalog);
  if (!query.success || !selected.success) notFound();
  const catalog = selected.data;
  const [missing, rows] = await Promise.all([
    entity === "product" ? missingProducts(actor) : [],
    listCatalog(
      actor,
      entity,
      entity === "product" ? "" : (query.data ?? ""),
      catalog,
    ),
  ]);
  const store = entity === "product" ? imageStore() : null;
  const matches =
    entity === "product"
      ? filterCatalog(
          rows.filter((row) => "kind" in row),
          query.data ?? "",
        )
      : rows;
  const pieces =
    entity === "product"
      ? rows.flatMap((row) =>
          "kind" in row && row.kind === "PIECE" && row.active
            ? [
                {
                  id: row.id,
                  nameAr: row.nameAr,
                  nameEn: row.nameEn,
                  aliases: row.aliases,
                  missing:
                    row.needsPicture ||
                    !row.images.length ||
                    row.images.some((image) => image.downloadFailed),
                },
              ]
            : [],
        )
      : undefined;
  return (
    <main className="desk management-desk">
      <header className="management-header">
        <h1>{ar[section]}</h1>
        <details className="add">
          <summary>{ar[add]}</summary>
          <CatalogForm
            available={!!store}
            key={catalog}
            catalog={catalog}
            entity={entity}
            requirePin={process.env.REQUIRE_PROVISIONED_PIN === "true"}
          />
        </details>
        {pieces && (
          <details className="add">
            <summary>{ar.productSet.add}</summary>
            <CatalogForm
              available={!!store}
              entity="product"
              key={catalog}
              catalog={catalog}
              pieces={pieces}
            />
          </details>
        )}
      </header>
      {section !== "users" && (
        <nav className="tools" aria-label={ar.navigation.catalog}>
          {(["products", "customers"] as const)
            .filter((key) => allowed(actor.role, sections[key][1]))
            .map((key) => (
              <Link
                key={key}
                className="shortcut-link"
                aria-current={section === key ? "page" : undefined}
                href={"/admin/" + key}
              >
                {ar[key]}
              </Link>
            ))}
        </nav>
      )}
      {entity === "product" && (
        <nav className="tools" aria-label={ar.products}>
          {Object.entries(ar.catalogs).map(([key, label]) => (
            <Link
              className="shortcut-link"
              key={key}
              aria-current={key === catalog ? "page" : undefined}
              href={"/admin/products?catalog=" + key}
            >
              {label}
            </Link>
          ))}
        </nav>
      )}
      {entity === "product" && (
        <div className="tools">
          <Link className="shortcut-link" href="/admin/pictures">
            {ar.images.bulk}
          </Link>
          <details>
            <summary>
              {ar.images.missing} ({missing.length})
            </summary>
            <ul>
              {missing.map((p) => (
                <li key={p.id}>
                  <Link
                    className="shortcut-link"
                    href={
                      "/admin/products?catalog=ENGLISH_PICTURE#product-" + p.id
                    }
                  >
                    <bdi>{p.nameEn}</bdi>
                  </Link>
                </li>
              ))}
            </ul>
          </details>
        </div>
      )}
      {entity === "product" && catalog === "ENGLISH_PICTURE" && !store && (
        <p role="status">{ar.images.disabled}</p>
      )}
      <SearchForm action={"/admin/" + section} className="search">
        {entity === "product" && (
          <input type="hidden" name="catalog" value={catalog} />
        )}
        <input
          key={query.data ?? ""}
          name="q"
          aria-label={ar.search}
          placeholder={ar.search}
          maxLength={180}
          defaultValue={query.data}
        />
      </SearchForm>
      <ul className="management-ledger">
        {matches.map((row) => (
          <li className="management-row" id={"product-" + row.id} key={row.id}>
            <h2>
              <bdi>{"nameAr" in row ? row.nameAr : row.name}</bdi>
              {"nameEn" in row && row.nameEn && <bdi> · {row.nameEn}</bdi>}
              {"kind" in row && row.kind === "SET" && (
                <span className="template-badge">
                  {" "}
                  {ar.productSet.name}
                  {catalog === "ENGLISH_PICTURE" && (
                    <>
                      {" "}
                      · {ar.productSet.pieces(row.components.length)} ·{" "}
                      {ar.productSet.missing(
                        row.components.filter(
                          (c) =>
                            pieces?.find((p) => p.id === c.pieceId)?.missing,
                        ).length,
                      )}
                    </>
                  )}
                </span>
              )}
            </h2>
            {"role" in row && (
              <p>
                {ar[row.role]} · <bdi>{row.username}</bdi>
              </p>
            )}
            {!row.active && <strong>{ar.archived}</strong>}
            {"needsReview" in row && row.needsReview && (
              <strong>{ar.needsReview}</strong>
            )}
            <div className="tools">
              <EditCatalogRow
                entity={entity}
                catalog={catalog}
                available={!!store}
                initialPictures={
                  "images" in row ? pictures(row.images, store) : []
                }
                row={row}
                pieces={
                  "kind" in row && row.kind === "SET" ? pieces : undefined
                }
              />
              {"needsReview" in row && row.needsReview && (
                <StateButton entity={entity} id={row.id} operation="review" />
              )}
              {row.active && (
                <StateButton entity={entity} id={row.id} operation="archive" />
              )}
            </div>
          </li>
        ))}
      </ul>
      {!matches.length && <p>{ar.empty}</p>}
    </main>
  );
}
