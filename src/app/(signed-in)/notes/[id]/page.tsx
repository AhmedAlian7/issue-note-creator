import Link from "@/app/brand/pending-link";
import { notFound } from "next/navigation";
import { redirectToApp } from "@/server/app-redirect";
import { z } from "zod";
import { id } from "@/lib/inputs";
import { filters } from "@/lib/note-filters";
import { notePdfName } from "@/lib/note-pdf-name";
import { ar } from "@/lib/i18n";
import { Prisma } from "@/generated/prisma/client";
import { guard } from "@/server/session";
import { allowed } from "@/server/permissions";
import { hasPdf } from "@/server/pdf-storage";
import { getNote, noteCatalog, archiveStatus } from "@/server/notes";
import { Editor } from "../editor";
import { PdfPreview } from "../pdf-preview";
import { VoidForm } from "../void-form";
import { RetryPictures } from "../retry-pictures";
const t = ar.notes;
export default async function NotePage(props: PageProps<"/notes/[id]">) {
  const user = await guard("note.read");
  const path = z
    .object({ id: z.union([id, z.literal("new")]) })
    .safeParse(await props.params);
  const query = z
    .object({
      customerId: id.optional(),
      amend: z.literal("1").optional(),
      archiveQuery: z.string().max(5000).optional(),
    })
    .safeParse(await props.searchParams);
  if (!path.success || !query.success) notFound();
  const key = path.data.id;
  const archiveParams = filters.safeParse(
    Object.fromEntries(new URLSearchParams(query.data.archiveQuery)),
  );
  const archiveHref =
    query.data.archiveQuery && archiveParams.success
      ? "/archive?" + new URLSearchParams(Object.entries(archiveParams.data))
      : "/archive";
  const note =
    key === "new"
      ? null
      : await getNote(user, key).catch((e) => {
          if (
            e instanceof Prisma.PrismaClientKnownRequestError &&
            e.code === "P2025"
          )
            notFound();
          throw e;
        });
  const confirmed = note?.status === "CONFIRMED" && !note.successor;
  const canAmend = confirmed && allowed(user.role, "note.supersede");
  const amend = !!query.data.amend && canAmend;
  if (
    !note ||
    amend ||
    (note.status === "DRAFT" && allowed(user.role, "note.edit"))
  ) {
    if (!note && !allowed(user.role, "note.create"))
      return redirectToApp("/workspace");
    return (
      <Editor
        {...await noteCatalog(user)}
        noteId={note?.id}
        updatedAt={note?.updatedAt.toISOString()}
        amend={!!amend}
        userId={allowed(user.role, "note.create") ? user.id : undefined}
        initial={{
          template: note?.template,
          customerId: note?.customerId ?? query.data.customerId ?? "",
          lines:
            note?.lines.map((l) => ({
              key: l.id,

              productId: l.productId,
              sourceSetId: l.sourceSetId,
              setGroupId: l.setGroupId,
              quantity: l.quantity,
              recipientName: l.recipientName,
              remarks: l.remarks ?? "",
              redRemark: l.redRemark,
            })) ?? [],
        }}
      />
    );
  }
  return (
    <main className="desk issued">
      <header>
        <p>
          {note.customer.nameAr} · {t[archiveStatus(note)]} · {t.version}{" "}
          {note.version}
        </p>
        <h1>
          {ar.notePdf.title} {note.number}
        </h1>
        <p>{note.date.toISOString().slice(0, 10)}</p>
      </header>
      {hasPdf(note) && note.number && (
        <PdfPreview
          key={note.id}
          id={note.id}
          filename={notePdfName(note.number, note.customer.nameAr)}
        />
      )}
      {note.number && (
        <details>
          <summary>{t.summary}</summary>
          <ol>
            {note.lines.map((line) => (
              <li key={line.id}>
                <bdi>{line.printedMainName ?? line.product.displayName}</bdi>{" "}
                {line.printedPieceName && <bdi> · {line.printedPieceName}</bdi>}{" "}
                · {line.quantity} ·{" "}
                <bdi>
                  {note.template === "ENGLISH_PICTURE"
                    ? line.recipientName
                    : line.remarks}
                </bdi>
              </li>
            ))}
          </ol>
        </details>
      )}
      {note.number && !hasPdf(note) && (
        <p role="status">{ar.issueUi.missingPdf}</p>
      )}
      {note.supersedesId && user.role === "OWNER" && (
        <Link className="shortcut-link" href={"/notes/" + note.supersedesId}>
          {ar.reports.history}
        </Link>
      )}
      {note.successor && note.successor.status !== "DRAFT" && (
        <Link className="shortcut-link" href={"/notes/" + note.successor.id}>
          {ar.issueUi.replacement}
        </Link>
      )}
      {note.voidReason && (
        <p>
          {t.reason} · {note.voidReason}
        </p>
      )}
      <nav className="menu">
        {allowed(user.role, "note.create") && (
          <Link href="/workspace">{t.newNote}</Link>
        )}
        <Link href={archiveHref}>{t.archive}</Link>
        {canAmend && (
          <Link href={"/notes/" + key + "?amend=1"}>{t.editConfirmed}</Link>
        )}
        {confirmed &&
          note.pictureIncomplete &&
          allowed(user.role, "picture.retry") && <RetryPictures id={key} />}
        {confirmed && allowed(user.role, "note.void") && <VoidForm id={key} />}
      </nav>
    </main>
  );
}
