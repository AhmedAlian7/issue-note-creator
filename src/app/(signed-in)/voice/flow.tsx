"use client";
import { Archive, Clock3, PenLine } from "lucide-react";
import { keeperKey, type EditorDraft } from "@/app/pwa/drafts";
import { useOnline } from "@/app/pwa/connectivity";
import { WaitingDrafts } from "@/app/pwa/waiting-drafts";
import { ar } from "@/lib/i18n";
import Link from "@/app/brand/pending-link";
import { useEffect, useState } from "react";
import { VoiceRecorder } from "./recorder";
import { FirstHelp } from "./help";
import { Editor } from "../notes/editor";
import { fromSpeech, type Item, type Product } from "./review-model";
export function VoiceFlow({
  picturesAvailable,
  products,
  limits,
  customers,
  userId,
  children,
  header,
  canConfirm = true,
}: {
  picturesAvailable?: boolean;
  products: Product[];
  limits?: { green: number; yellow: number };
  customers: Item[];
  userId: string;
  header?: React.ReactNode;
  canConfirm?: boolean;
  children?: React.ReactNode;
}) {
  const [draft, setDraft] = useState<
    (EditorDraft & { queueId?: string }) | null
  >(null);
  const online = useOnline();
  const [customerId, setCustomerId] = useState("");
  const selected = customers.find((c) => c.id === customerId);
  useEffect(() => {
    if (!canConfirm) return;
    try {
      localStorage.setItem(keeperKey, userId);
    } catch {}
  }, [canConfirm, userId]);

  const waiting = canConfirm && (
    <WaitingDrafts
      userId={userId}
      review={(item) => {
        const saved =
          item.editor ?? (item.result && { data: fromSpeech(item.result) });
        if (!saved) return;
        setDraft({ ...saved, queueId: item.id });
        window.scrollTo(0, 0);
      }}
    />
  );
  return (
    <>
      <FirstHelp userId={userId} />
      {!online && !draft && (
        <p className="report-panel" role="status">
          {ar.pwa.offline}
        </p>
      )}
      {draft ? (
        <Editor
          voice
          canConfirm={canConfirm}
          userId={userId}
          queueId={draft.queueId}
          noteId={draft.noteId}
          updatedAt={draft.updatedAt}
          initial={draft.data}
          picturesAvailable={picturesAvailable}
          products={products}
          limits={limits}
          customers={customers}
          onBack={() => setDraft(null)}
        />
      ) : (
        <>
          {header}
          <div className="capture-customer">
            <label>
              {ar.pictureNote.captureCustomer}
              <select
                value={customerId}
                onChange={(e) => setCustomerId(e.target.value)}
              >
                <option value="">{ar.pictureNote.optionalCustomer}</option>
                {customers
                  .filter((c) => c.active)
                  .map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.nameAr}
                    </option>
                  ))}
              </select>
            </label>
          </div>
          <VoiceRecorder
            selection={{ template: selected?.defaultTemplate, customerId }}
            userId={canConfirm ? userId : undefined}
            alternative={
              canConfirm && (
                <Link
                  className="shortcut-link"
                  href={
                    customerId
                      ? "/notes/new?customerId=" + customerId
                      : "/notes/new"
                  }
                >
                  <PenLine size={20} aria-hidden />
                  {ar.navigation.manual}
                </Link>
              )
            }
            onResult={(r) => {
              setDraft({ data: fromSpeech(r) });
              window.scrollTo(0, 0);
            }}
          />
          {canConfirm && (
            <nav
              className="tools intake-links"
              aria-label={ar.navigation.dispatch}
            >
              <a className="shortcut-link" href="#pending-drafts">
                <Clock3 size={20} aria-hidden />
                {ar.pwa.waiting}
              </a>
              <Link className="shortcut-link" href="/archive">
                <Archive size={20} aria-hidden />
                {ar.notes.archive}
              </Link>
            </nav>
          )}
        </>
      )}
      <div hidden={!!draft}>{waiting}</div>
      {!draft && children}
    </>
  );
}
