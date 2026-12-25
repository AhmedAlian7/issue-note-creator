"use client";
import {
  Archive,
  ChartNoAxesCombined,
  ClipboardPenLine,
  ContactRound,
  LayoutDashboard,
  Menu,
  PackagePlus,
  Settings,
  Sofa,
  UsersRound,
  Send,
  type LucideIcon,
} from "lucide-react";
import Link from "@/app/brand/pending-link";
import { usePathname } from "next/navigation";
import { useRef } from "react";
import { ar } from "@/lib/i18n";

const icons: Record<string, LucideIcon> = {
  "/dashboard": LayoutDashboard,
  "/workspace": ClipboardPenLine,
  "/archive": Archive,
  "/admin/products": Sofa,
  "/products/new": PackagePlus,
  "/admin/customers": ContactRound,
  "/admin/telegram": Send,
  "/admin/telegram/quality": ChartNoAxesCombined,
  "/settings": Settings,
  "/admin/users": UsersRound,
};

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
        {items.map(({ href, label, paths }) => {
          const Icon = icons[href];
          return (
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
              {Icon && <Icon size={21} strokeWidth={1.7} aria-hidden />} {label}
            </Link>
          );
        })}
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
        <summary>
          <Menu size={21} aria-hidden />
          {ar.navigation.menu}
        </summary>
        <nav aria-label={ar.navigation.menu}>
          {links}
          {account}
        </nav>
      </details>
    </>
  );
}
