import { VoiceFlow } from "../voice/flow";
import Link from "@/app/brand/pending-link";
import { guard } from "@/server/session";
import { allowed } from "@/server/permissions";
import { SubmitButton } from "@/app/brand/submit-button";
import { ar } from "@/lib/i18n";
import { recentNotes, duplicateNote, noteCatalog } from "@/server/notes";
import { redirectToApp } from "@/server/app-redirect";
import { NoteList } from "../notes/note-list";

export async function NoteIntake({
  voiceShortcut = false,
}: {
  voiceShortcut?: boolean;
}) {
  const user = await guard("workspace");
  const canConfirm = allowed(user.role, "note.create");
  if (!canConfirm && !voiceShortcut) return redirectToApp("/admin/products");
  const [recent, catalog] = await Promise.all([
    canConfirm ? recentNotes(user) : null,
    noteCatalog(user, "all"),
  ]);
  const header = (
    <header>
      <h1>{recent ? ar.notes.newNote : ar.voice.title}</h1>
      <p>{ar.navigation.recordHint}</p>
    </header>
  );
  const shortcuts = recent && (
    <div className="workspace-notes">
      {!!recent.customers.length && (
        <section>
          <h2>{ar.notes.shortcuts}</h2>
          <div className="choices">
            {recent.customers.map((c) => (
              <Link
                className="shortcut-link"
                key={c.id}
                href={"/notes/new?customerId=" + c.id}
              >
                <bdi>{c.nameAr}</bdi>
                <small className="template-badge">
                  {ar.templates[c.defaultTemplate]}
                </small>
              </Link>
            ))}
          </div>
        </section>
      )}
      <section className="ledger-section">
        <h2>{ar.notes.recent}</h2>
        {recent.rows[0] && (
          <form
            action={async () => {
              "use server";
              const actor = await guard("note.create");
              const copy = await duplicateNote(actor, recent.rows[0].id);
              return redirectToApp("/notes/" + copy.id);
            }}
          >
            <SubmitButton pendingLabel={ar.pending.copy} className="secondary">
              {ar.notes.duplicate}
            </SubmitButton>
          </form>
        )}
        <NoteList rows={recent.rows} />
      </section>
    </div>
  );
  return (
    <main className="desk intake-desk">
      <VoiceFlow
        userId={user.id}
        header={header}
        canConfirm={canConfirm}
        {...catalog}
      >
        {shortcuts}
      </VoiceFlow>
    </main>
  );
}
