"use client";

import { useEffect, useRef, useTransition } from "react";
import { useRouter } from "next/navigation";
import { PendingIndicator } from "@/app/brand/pending-indicator";
import Link from "@/app/brand/pending-link";
import { ar } from "@/lib/i18n";

export function ArchiveSearch({
  children,
  query,
  showClear,
}: {
  children: React.ReactNode;
  query: string;
  showClear: boolean;
}) {
  const formRef = useRef<HTMLFormElement>(null);
  const submitted = useRef<string | null>(null);
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);

  useEffect(() => () => clearTimeout(timer.current), []);

  useEffect(() => {
    const values = new URLSearchParams(query);
    values.sort();
    if (submitted.current === values.toString()) {
      submitted.current = null;
      return;
    }
    clearTimeout(timer.current);
    for (const field of formRef.current?.elements ?? []) {
      if (
        field instanceof HTMLInputElement ||
        field instanceof HTMLSelectElement
      )
        field.value =
          values.get(field.name) ??
          (field.name === "status" ? "CONFIRMED" : "");
    }
  }, [query, showClear]);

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
    query.sort();
    submitted.current = query.toString();
    const href = query.size ? "/archive?" + query : "/archive";
    startTransition(() => router.replace(href, { scroll: false }));
  }

  return (
    <>
      <form
        ref={formRef}
        className="fields archive-search"
        action="/archive"
        onChange={(event) => {
          const form = event.currentTarget;
          if (
            event.target instanceof HTMLSelectElement &&
            event.target.name === "template"
          ) {
            const product = form.elements.namedItem("productId");
            if (product instanceof HTMLSelectElement) product.value = "";
          }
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
      {showClear && (
        <Link
          className="shortcut-link"
          href="/archive"
          onNavigate={() => {
            clearTimeout(timer.current);
            submitted.current = null;
          }}
        >
          {ar.issueUi.clearFilters}
        </Link>
      )}
    </>
  );
}
