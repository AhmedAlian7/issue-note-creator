import { guard } from "@/server/session";
import { listNotes, noteCatalog } from "@/server/notes";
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
  const hasFilters = !!(f.from || f.to || f.productId);
  const query = parsed.success
    ? new URLSearchParams(Object.entries(f)).toString()
    : "";
  const [rows, { products }] = await Promise.all([
    parsed.success
      ? listNotes(user, { ...f, status: f.status ?? "CONFIRMED" })
      : [],
    noteCatalog(user),
  ]);
  return (
    <main className="desk archive-desk">
      <header>
        <h1>{t.archive}</h1>
      </header>
      <ArchiveSearch>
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
              {t.from}
              <input type="date" name="from" defaultValue={f.from} />
            </label>
            <label>
              {t.to}
              <input type="date" name="to" defaultValue={f.to} />
            </label>
            <label>
              {ar.products}
              <select name="productId" defaultValue={f.productId}>
                <option value="">{t.all}</option>
                {products.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.nameAr}
                  </option>
                ))}
              </select>
            </label>
          </div>
        </details>
      </ArchiveSearch>
      {(query || !parsed.success) && (
        <a className="shortcut-link" href="/archive">
          {ar.issueUi.clearFilters}
        </a>
      )}
      {parsed.success ? (
        <section className="ledger-section archive-results">
          <NoteList
            rows={rows}
            archiveQuery={query}
            empty={query ? ar.issueUi.noMatches : ar.empty}
          />
        </section>
      ) : (
        <p role="alert">{ar.invalid}</p>
      )}
    </main>
  );
}
