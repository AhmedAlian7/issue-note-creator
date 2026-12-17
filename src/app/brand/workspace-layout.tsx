import Link from "@/app/brand/pending-link";
import { SubmitButton } from "@/app/brand/submit-button";
import { ar } from "@/lib/i18n";
import { workspaceHome } from "@/lib/workspace-home";
import { allowed } from "@/server/permissions";
import { currentUser } from "@/server/session";
import { signOut } from "../login/actions";
import { Navigation, type Destination } from "./navigation";
import { Wordmark } from "./wordmark";

export default async function WorkspaceLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const user = await currentUser();
  if (!user) return children;
  const { role } = user;
  const home = workspaceHome(role);
  const dispatch: Destination[] = [
    ...(allowed(role, "settings.manage")
      ? [{ href: "/dashboard", label: ar.reports.dashboard }]
      : []),
    ...(allowed(role, "note.create")
      ? [
          {
            href: "/workspace",
            label: ar.workspace,
            paths: ["/voice", "/notes/new"],
          },
        ]
      : []),
    { href: "/archive", label: ar.notes.archive },
  ];
  const catalog: Destination[] = [];
  if (allowed(role, "product.manage"))
    catalog.push({ href: "/admin/products", label: ar.products });
  else if (allowed(role, "product.add"))
    catalog.push({ href: "/products/new", label: ar.addProduct });
  if (allowed(role, "customer.manage"))
    catalog.push({ href: "/admin/customers", label: ar.customers });

  const integrations: Destination[] = [];
  const management: Destination[] = [];
  if (allowed(role, "telegram.manage")) {
    integrations.push({ href: "/admin/telegram", label: ar.telegram.title });
    const group = allowed(role, "settings.manage") ? management : integrations;
    group.push({ href: "/settings", label: ar.reports.settings });
  }
  if (allowed(role, "telegram.quality"))
    integrations.push({
      href: "/admin/telegram/quality",
      label: ar.quality.title,
    });
  if (allowed(role, "user.screen"))
    management.push({ href: "/admin/users", label: ar.users });

  const groups = [
    { label: ar.navigation.dispatch, items: dispatch },
    { label: ar.navigation.catalog, items: catalog },
    { label: ar.navigation.integrations, items: integrations },
    { label: ar.navigation.management, items: management },
  ];
  if (role === "ADMIN") groups.unshift(...groups.splice(1, 1));
  return (
    <div className="brand-shell">
      <a className="brand-skip" href="#workspace-content">
        {ar.navigation.skip}
      </a>
      <aside className="brand-sidebar">
        <Link href={home} aria-label={ar.workspace}>
          <Wordmark />
        </Link>
        <Navigation
          groups={groups}
          account={
            <form action={signOut} className="brand-account">
              <bdi>{user.name}</bdi>
              <span>{ar[role]}</span>
              <SubmitButton pendingLabel={ar.pending.logout}>
                {ar.logout}
              </SubmitButton>
            </form>
          }
        />
      </aside>
      <div className="brand-content" id="workspace-content" tabIndex={-1}>
        {children}
      </div>
    </div>
  );
}
