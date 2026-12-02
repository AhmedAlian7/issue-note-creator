"use client";
import Link from "@/app/brand/pending-link";
import { usePathname } from "next/navigation";
import { useRef } from "react";
import { ar } from "@/lib/i18n";

export type Destination = {
  href: string;
  label: string;
  paths?: string[];
};

export function Navigation({
  groups,
  account,
}: {
  groups: { label: string; items: Destination[] }[];
  account: React.ReactNode;
}) {
  const pathname = usePathname();
  const menu = useRef<HTMLDetailsElement>(null);
  const activePath =
    pathname.startsWith("/notes/") && pathname !== "/notes/new"
      ? "/archive"
      : pathname;
  const links = groups
    .filter(({ items }) => items.length)
    .map(({ label, items }) => (
      <div className="brand-nav-group" key={label}>
        <span>{label}</span>
        {items.map(({ href, label, paths }) => (
          <Link
            key={href}
            href={href}
            aria-current={
              href === activePath || paths?.includes(activePath)
                ? "page"
                : undefined
            }
            onClick={() => menu.current?.removeAttribute("open")}
          >
            {label}
          </Link>
        ))}
      </div>
    ));

  return (
    <>
      <nav aria-label={ar.navigation.menu} className="brand-desktop-nav">
        {links}
        {account}
      </nav>
      <details
        ref={menu}
        className="brand-mobile-nav"
        onKeyDown={(event) => {
          if (event.key === "Escape" && menu.current?.open) {
            menu.current.open = false;
            menu.current.querySelector("summary")?.focus();
          }
        }}
      >
        <summary>{ar.navigation.menu}</summary>
        <nav aria-label={ar.navigation.menu}>
          {links}
          {account}
        </nav>
      </details>
    </>
  );
}
