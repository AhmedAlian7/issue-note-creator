"use client";

import { useEffect, useRef, useTransition } from "react";
import { useRouter } from "next/navigation";
import { PendingIndicator } from "@/app/brand/pending-indicator";
import { ar } from "@/lib/i18n";

export function ArchiveSearch({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);

  useEffect(() => () => clearTimeout(timer.current), []);

  function search(form: HTMLFormElement) {
    clearTimeout(timer.current);
    const query = new URLSearchParams();
    for (const [key, value] of new FormData(form)) {
      if (
        typeof value === "string" &&
        value.trim() &&
        !(key === "status" && value === "CONFIRMED")
      )
        query.set(key, value.trim());
    }
    const href = query.size ? "/archive?" + query : "/archive";
    startTransition(() => router.replace(href, { scroll: false }));
  }

  return (
    <form
      className="fields archive-search"
      action="/archive"
      onChange={(event) => {
        const form = event.currentTarget;
        clearTimeout(timer.current);
        timer.current = setTimeout(() => search(form), 350);
      }}
      onSubmit={(event) => {
        event.preventDefault();
        search(event.currentTarget);
      }}
    >
      {children}
      <button type="submit">{ar.search}</button>
      {pending && (
        <span className="navigation-progress" role="status">
          <PendingIndicator>{ar.pending.navigation}</PendingIndicator>
        </span>
      )}
    </form>
  );
}
