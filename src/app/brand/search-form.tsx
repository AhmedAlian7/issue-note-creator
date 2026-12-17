"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { ar } from "@/lib/i18n";
import { ActionButton } from "@/app/brand/submit-button";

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
      <ActionButton
        type="submit"
        busy={pending}
        pendingLabel={ar.pending.search}
      >
        {ar.search}
      </ActionButton>
    </form>
  );
}
