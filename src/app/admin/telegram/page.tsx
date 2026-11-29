import { ar } from "@/lib/i18n";
import { guard } from "@/server/session";
import { telegramAdmin } from "@/server/telegram/accounts";
import { SubmitButton } from "@/app/brand/submit-button";
import { GenerateForm } from "./generate-form";
import { revoke, toggle } from "./actions";
export default async function TelegramPage() {
  const actor = await guard("telegram.manage");
  const { enabled, users } = await telegramAdmin(actor);
  const manageable = (u: (typeof users)[number]) =>
    actor.role === "OWNER" || u.role !== "OWNER";
  const linked = users.filter((u) => u.telegramLink);
  const t = ar.telegram;
  return (
    <main className="desk narrow">
      <h1>{t.title}</h1>
      <form action={toggle}>
        <input type="hidden" name="enabled" value={String(!enabled)} />
        <button
          type="submit"
          role="switch"
          aria-checked={enabled}
          aria-label={t.enabled}
        >
          {t.enabled} · {enabled ? t.active : t.revoked}
        </button>
      </form>
      <GenerateForm
        users={users
          .filter((u) => u.active && manageable(u))
          .map(({ id, name }) => ({ id, name }))}
      />
      <h2>{t.accounts}</h2>
      {!linked.length && <p>{t.empty}</p>}
      <ul>
        {linked.map((u) => (
          <li key={u.id}>
            <h2>{u.name}</h2>
            <p>
              {u.active && u.telegramLink!.active ? t.active : t.revoked} ·{" "}
              <time dateTime={u.telegramLink!.linkedAt.toISOString()}>
                {u.telegramLink!.linkedAt.toLocaleDateString("ar-EG", {
                  timeZone: "Africa/Cairo",
                })}
              </time>
            </p>
            {u.telegramLink!.active && manageable(u) && (
              <form action={revoke}>
                <input type="hidden" name="userId" value={u.id} />
                <SubmitButton>{t.revoke}</SubmitButton>
              </form>
            )}
          </li>
        ))}
      </ul>
    </main>
  );
}
