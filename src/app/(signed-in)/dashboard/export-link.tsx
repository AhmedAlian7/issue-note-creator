"use client";
import { ActionButton } from "@/app/brand/submit-button";
import { ar } from "@/lib/i18n";
import { useState } from "react";
export function ExportLink({
  href,
  format,
  children,
}: {
  href: string;
  format: "csv" | "xlsx";
  children: React.ReactNode;
}) {
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  return (
    <>
      <ActionButton
        data-export-url={href}
        type="button"
        className="secondary"
        busy={busy}
        pendingLabel={ar.pending.export}
        onClick={async () => {
          setBusy(true);
          setFailed(false);
          try {
            const res = await fetch(href);
            if (!res.ok || res.redirected) throw Error();
            const url = URL.createObjectURL(await res.blob());
            const link = document.createElement("a");
            link.href = url;
            link.download =
              res.headers
                .get("content-disposition")
                ?.match(/filename="([^"]+)"/)?.[1] ?? "report." + format;
            link.click();
            setTimeout(() => URL.revokeObjectURL(url), 60000);
          } catch {
            setFailed(true);
          } finally {
            setBusy(false);
          }
        }}
      >
        {children}
      </ActionButton>
      {failed && <span role="alert">{ar.notes.error}</span>}
    </>
  );
}
