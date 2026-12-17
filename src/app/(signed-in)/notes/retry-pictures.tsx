"use client";
import { ActionButton } from "@/app/brand/submit-button";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { ar } from "@/lib/i18n";
import { command, CommandError } from "./command";

export function RetryPictures({ id }: { id: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function retry() {
    if (busy || !window.confirm(ar.pictureNote.approve)) return;
    setBusy(true);
    setError("");
    try {
      const result = await command({
        action: "retryPictures",
        id,
        approved: true,
      });
      router.replace("/notes/" + result.id);
    } catch (e) {
      setError(e instanceof CommandError ? e.message : ar.notes.error);
      setBusy(false);
    }
  }
  return (
    <>
      <ActionButton
        type="button"
        busy={busy}
        pendingLabel={ar.pending.retry}
        onClick={retry}
      >
        {ar.pictureNote.retry}
      </ActionButton>
      {error && <p role="alert">{error}</p>}
    </>
  );
}
