import Link from "@/app/brand/pending-link";
import { ar } from "@/lib/i18n";
import { company, defaultCompany, frequencies } from "@/lib/report-config";
import { defaults, thresholds } from "@/ai/contracts";
import { guard } from "@/server/session";
import { loadTelegramSettings } from "@/server/telegram/settings";
import { db } from "@/server/db";
import { getSchedule, confirmationEmailInput } from "@/server/settings";
import { failedReports } from "@/server/reports/delivery";
import { SettingsForm } from "./settings-form";
import { TelegramSettingsForm } from "./telegram-settings-form";
const t = ar.reports;
export default async function Settings() {
  const actor = await guard("telegram.manage");
  return (
    <main className="desk management-desk">
      <header>
        <h1>{actor.role === "OWNER" ? t.settings : ar.telegram.settings}</h1>
      </header>
      <TelegramSettingsForm
        settings={await loadTelegramSettings()}
        showHeading={actor.role === "OWNER"}
      />
      {actor.role === "OWNER" && <OwnerSettings />}
    </main>
  );
}

async function OwnerSettings() {
  const [schedule, rows, failed] = await Promise.all([
    getSchedule(),
    db.setting.findMany({
      where: {
        key: {
          in: [
            "numberingStart",
            "company",
            "voiceThresholds",
            "confirmationEmail",
          ],
        },
      },
    }),
    failedReports(),
  ]);
  const values = Object.fromEntries(rows.map((r) => [r.key, r.value]));
  return (
    <>
      <nav className="tools">
        <Link className="shortcut-link" href="/dashboard">
          {t.dashboard}
        </Link>
      </nav>
      <SettingsForm
        schedule={schedule}
        confirmation={
          confirmationEmailInput.safeParse(values.confirmationEmail).data ?? {
            enabled: false,
            recipients: Array.from(
              new Set(frequencies.flatMap((key) => schedule[key].recipients)),
            ).slice(0, 100),
          }
        }
        company={company.safeParse(values.company).data ?? defaultCompany}
        start={Number(values.numberingStart ?? 973)}
        limits={thresholds.safeParse(values.voiceThresholds).data ?? defaults}
      />
      <section className="report-panel">
        <h2>{t.failed}</h2>
        {failed.length ? (
          <ul>
            {failed.map((r) => (
              <li key={r.type + r.period}>
                {r.type === "confirmation"
                  ? ar.confirmationEmail.settings
                  : t[frequencies.find((k) => k === r.type)!]}{" "}
                · <bdi>{r.period}</bdi> · {r.error ?? t.uncertain}
              </li>
            ))}
          </ul>
        ) : (
          <p>{ar.empty}</p>
        )}
      </section>
    </>
  );
}
