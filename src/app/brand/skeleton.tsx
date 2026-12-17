import { ar } from "@/lib/i18n";
export function Skeleton({
  view = "list",
}: {
  view?: "list" | "editor" | "dashboard";
}) {
  return (
    <div
      role="status"
      aria-label={ar.pending.navigation}
      className="loading-shell"
      data-view={view}
    >
      {[1, 2, 3, 4, 5].map((k) => (
        <span key={k} />
      ))}
    </div>
  );
}
