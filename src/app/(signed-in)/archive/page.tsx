import { guard } from "@/server/session";
import { archivePageSize, listNotes, noteCatalog } from "@/server/notes";
import Link from "@/app/brand/pending-link";
import { filters } from "@/lib/note-filters";
import { ArchiveSearch } from "./archive-search";
import { ar } from "@/lib/i18n";
import { NoteList } from "../notes/note-list";
const t = ar.notes;
export default async function Archive({ searchParams }: PageProps<"/archive">) {
  const user = await guard("note.read");
  const parsed = filters.safeParse(
    Object.fromEntries(
      Object.entries(await searchParams).filter(([, v]) => v !== ""),
    ),
  );
  const f = parsed.data ?? {};
  const hasFilters = !!(
    f.template ||
    f.from ||
    f.to ||
    f.amended ||
    f.customerId ||
    f.productId
  );
  const query = parsed.success
    ? new URLSearchParams(Object.entries(f)).toString()
    : "";
  const [rows, { customers, products }] = await Promise.all([
    parsed.success
      ? listNotes(user, { ...f, status: f.status ?? "CONFIRMED" })
      : [],
    noteCatalog(user, f.template ?? "all", false),
  ]);
  const page = rows.slice(0, archivePageSize);
  const last = page.at(-1);
  const next = new URLSearchParams(query);
  if (last) next.set("before", last.createdAt.toISOString() + "|" + last.id);
  const first = new URLSearchParams(query);
  first.delete("before");
  return (
    <main className="desk archive-desk">
      <header>
        <h1>{t.archive}</h1>
      </header>
      <ArchiveSearch query={query} showClear={!!query || !parsed.success}>
        <label>
          {t.search}
          <input name="q" defaultValue={f.q} maxLength={180} dir="auto" />
        </label>
        <label>
          {t.status}
          <select name="status" defaultValue={f.status ?? "CONFIRMED"}>
            <option value="CONFIRMED">{t.CONFIRMED}</option>
            <option value="ALL">{t.all}</option>
            {(["DRAFT", "VOIDED", "SUPERSEDED"] as const).map((status) => (
              <option key={status} value={status}>
                {t[status]}
              </option>
            ))}
          </select>
        </label>
        <details open={hasFilters}>
          <summary>{ar.issueUi.archiveFilters}</summary>
          <div className="filter-grid">
            <label>
              {ar.template}
              <select name="template" defaultValue={f.template}>
                <option value="">{t.all}</option>
                {Object.entries(ar.templates).map(([key, label]) => (
                  <option key={key} value={key}>
                    {label}
                  </option>
                ))}
              </select>
            </label>
            <label>
              {t.from}
              <input type="date" name="from" defaultValue={f.from} />
            </label>
            <label>
              {t.to}
              <input type="date" name="to" defaultValue={f.to} />
            </label>
            <label>
              {t.version}
              <select name="amended" defaultValue={f.amended}>
                <option value="">{t.all}</option>
                <option value="1">{ar.reports.revised}</option>
              </select>
            </label>
            <label>
              {t.customer}
              <select name="customerId" defaultValue={f.customerId}>
                <option value="">{t.all}</option>
                {customers.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.nameAr}
                  </option>
                ))}
              </select>
            </label>
            <label>
              {ar.products}
              <select name="productId" defaultValue={f.productId}>
                <option value="">{t.all}</option>
                {products
                  .filter(
                    (p) =>
                      p.kind === "PIECE" || p.catalog === "ENGLISH_PICTURE",
                  )
                  .map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.catalog === "ENGLISH_PICTURE" ? p.nameEn : p.nameAr}
                    </option>
                  ))}
              </select>
            </label>
          </div>
        </details>
      </ArchiveSearch>
      {parsed.success ? (
        <section className="ledger-section archive-results">
          <NoteList
            rows={page}
            archiveQuery={query}
            empty={query ? ar.issueUi.noMatches : ar.empty}
          />
          {(f.before || rows.length > archivePageSize) && (
            <nav className="tools" aria-label={ar.issueUi.archivePages}>
              {f.before && (
                <Link
                  className="shortcut-link"
                  href={"/archive?" + first}
                  prefetch={false}
                >
                  {ar.issueUi.archiveFirst}
                </Link>
              )}
              {rows.length > archivePageSize && (
                <Link
                  className="shortcut-link"
                  href={"/archive?" + next}
                  prefetch={false}
                >
                  {ar.issueUi.archiveNext}
                </Link>
              )}
            </nav>
          )}
        </section>
      ) : (
        <p role="alert">{ar.invalid}</p>
      )}
    </main>
  );
}
