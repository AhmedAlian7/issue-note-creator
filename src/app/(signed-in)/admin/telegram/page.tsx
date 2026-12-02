import { ar } from "@/lib/i18n";
import { guard } from "@/server/session";
import { telegramAdmin } from "@/server/telegram/accounts";
import { recentLearnedAliases } from "@/server/telegram/aliases";
import { telegramWebhookInfo } from "@/server/telegram/webhook";
import { SubmitButton } from "@/app/brand/submit-button";
import { GenerateForm } from "./generate-form";
import { WebhookForm } from "./webhook-form";
import { removeAlias, revoke, toggle } from "./actions";
export default async function TelegramPage() {
  const actor = await guard("telegram.manage");
  const [{ enabled, users }, aliases, webhook] = await Promise.all([
    telegramAdmin(actor),
    recentLearnedAliases(actor),
    telegramWebhookInfo(),
  ]);
  const manageable = (u: (typeof users)[number]) =>
    actor.role === "OWNER" || u.role !== "OWNER";
  const linked = users.filter((u) => u.telegramLink);
  const t = ar.telegram;
  return (
    <main className="desk management-desk">
      <header className="management-header">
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
      </header>
      <div className="management-grid">
        <GenerateForm
          users={users
            .filter((u) => u.active && manageable(u))
            .map(({ id, name }) => ({ id, name }))}
        />
        <section className="report-panel">
          <h2>{t.webhook}</h2>
          {webhook ? (
            <dl>
              <dt>{t.webhookUrl}</dt>
              <dd>
                <bdi>{webhook.url || t.webhookNotRegistered}</bdi>
              </dd>
              <dt>{t.webhookPending}</dt>
              <dd>{webhook.pendingUpdates.toLocaleString("ar-EG")}</dd>
              <dt>{t.webhookLastError}</dt>
              <dd>
                <bdi>{webhook.lastError ?? t.webhookNoError}</bdi>
                {webhook.lastErrorAt && (
                  <p>
                    <time dateTime={webhook.lastErrorAt}>
                      {new Date(webhook.lastErrorAt).toLocaleString("ar-EG", {
                        timeZone: "Africa/Cairo",
                      })}
                    </time>
                  </p>
                )}
              </dd>
            </dl>
          ) : (
            <p>{t.webhookUnavailable}</p>
          )}
          {process.env.TELEGRAM_MODE === "webhook" && <WebhookForm />}
        </section>
      </div>
      <section className="ledger-section">
        <h2>{t.accounts}</h2>
        {!linked.length && <p>{t.empty}</p>}
        <ul className="management-ledger">
          {linked.map((u) => (
            <li className="management-row" key={u.id}>
              <h3>
                <bdi>{u.name}</bdi>
              </h3>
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
      </section>
      <section className="report-panel">
        <h2>{t.aliasesTitle}</h2>
        {!aliases.length && <p>{t.aliasesEmpty}</p>}
        <ul className="management-ledger">
          {aliases.map(
            ({ productId, product, alias, learnedAt, learnedBy }) => (
              <li
                className="management-row"
                key={JSON.stringify([productId, alias])}
              >
                <p>
                  <bdi>{alias}</bdi> · {product}
                </p>
                <p>
                  <time dateTime={learnedAt.toISOString()}>
                    {learnedAt.toLocaleDateString("ar-EG", {
                      timeZone: "Africa/Cairo",
                    })}
                  </time>
                  {learnedBy && <> · {learnedBy}</>}
                </p>
                <form action={removeAlias}>
                  <input type="hidden" name="productId" value={productId} />
                  <input type="hidden" name="alias" value={alias} />
                  <SubmitButton>{t.removeAlias}</SubmitButton>
                </form>
              </li>
            ),
          )}
        </ul>
      </section>
    </main>
  );
}
