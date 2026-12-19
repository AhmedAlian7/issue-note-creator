import { pictures, imageStore, missingProducts } from "@/server/images";
import Link from "@/app/brand/pending-link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { SearchForm } from "@/app/brand/search-form";
import { ar } from "@/lib/i18n";
import { filterCatalog, listCatalog } from "@/server/catalog-list";
import { guard } from "@/server/session";
import { db } from "@/server/db";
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
  searchParams: Promise<{ filter?: string | string[]; q?: string | string[] }>;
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
  const selected = z
    .enum(["all", "piece", "set", "review", "failed"])
    .default("all")
    .safeParse((await searchParams).filter);
  if (!query.success || !selected.success) notFound();
  const filter = selected.data;
  const [missing, rows, customers] = await Promise.all([
    entity === "product" ? missingProducts(actor) : [],
    listCatalog(actor, entity, entity === "product" ? "" : (query.data ?? "")),
    entity === "product"
      ? db.customer.findMany({
          where: { active: true },
          select: { id: true, nameAr: true, active: true },
          orderBy: { nameAr: "asc" },
        })
      : undefined,
  ]);
  const store = entity === "product" ? imageStore() : null;
  const matches =
    entity === "product"
      ? filterCatalog(
          rows
            .filter((row) => "kind" in row)
            .filter(
              (row) =>
                filter === "all" ||
                (filter === "review"
                  ? row.needsReview
                  : filter === "failed"
                    ? row.images.some((img) => img.downloadFailed)
                    : row.kind === filter.toUpperCase()),
            ),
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
                  displayName: row.displayName,
                  aliases: row.aliases,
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
            customers={customers}
            available={!!store}
            existing={pieces}
            canSuggest
            entity={entity}
            requirePin={process.env.REQUIRE_PROVISIONED_PIN === "true"}
          />
        </details>
        {pieces && (
          <details className="add">
            <summary>{ar.productSet.add}</summary>
            <CatalogForm
              customers={customers}
              available={!!store}
              entity="product"
              existing={pieces}
              canSuggest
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
          {Object.entries(ar.filters).map(([key, label]) => (
            <Link
              className="shortcut-link"
              key={key}
              aria-current={key === filter ? "page" : undefined}
              href={
                "/admin/products?" +
                new URLSearchParams({
                  filter: key,
                  ...(query.data ? { q: query.data } : {}),
                })
              }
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
                    href={"/admin/products#product-" + p.id}
                  >
                    <bdi>{p.displayName}</bdi>
                  </Link>
                </li>
              ))}
            </ul>
          </details>
        </div>
      )}
      {entity === "product" && !store && (
        <p role="status">{ar.images.disabled}</p>
      )}
      <SearchForm action={"/admin/" + section} className="search">
        {entity === "product" && (
          <input type="hidden" name="filter" value={filter} />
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
              {"images" in row && row.images.length > 0 && store && (
                <img
                  alt=""
                  loading="lazy"
                  width={56}
                  height={44}
                  src={pictures(row.images, store)[0]?.url}
                />
              )}
              <bdi>
                {"displayName" in row
                  ? row.displayName
                  : "nameAr" in row
                    ? row.nameAr
                    : row.name}
              </bdi>
              {"kind" in row && row.kind === "SET" && (
                <small>
                  {" "}
                  · {ar.productSet.name} ·{" "}
                  {ar.productSet.pieces(row.components.length)}
                </small>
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
                customers={customers}
                entity={entity}
                canSuggest
                existing={pieces}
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
