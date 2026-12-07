"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { ar } from "@/lib/i18n";
import { PendingIndicator } from "./pending-indicator";

export function SearchForm({
  action,
  children,
  className,
}: {
  action: string;
  children: React.ReactNode;
  className: string;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  return (
    <form
      action={action}
      className={className}
      onSubmit={(event) => {
        event.preventDefault();
        const query = new URLSearchParams();
        for (const [name, value] of new FormData(event.currentTarget)) {
          if (typeof value === "string") query.append(name, value);
        }
        startTransition(() => router.push(action + "?" + query));
      }}
    >
      {children}
      <button type="submit" disabled={pending}>
        {ar.search}
      </button>
      {pending && (
        <span className="navigation-progress" role="status">
          <PendingIndicator />
        </span>
      )}
    </form>
  );
}
