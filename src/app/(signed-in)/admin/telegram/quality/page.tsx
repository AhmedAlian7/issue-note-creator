import { ar } from "@/lib/i18n";
import { guard } from "@/server/session";
import { telegramQuality } from "@/server/telegram/quality";

const t = ar.quality;
const format = new Intl.NumberFormat("ar-EG", { maximumFractionDigits: 2 });
const columns = [
  "messages",
  "noQuestions",
  "withQuestions",
  "averageQuestions",
  "web",
  "telegram",
] as const;
const labels = [
  t.messages,
  t.noQuestions,
  t.withQuestions,
  t.averageQuestions,
  t.WEB,
  t.TELEGRAM,
];

export default async function QualityPage() {
  const { days, questions } = await telegramQuality(
    await guard("telegram.quality"),
  );
  return (
    <main className="desk management-desk">
      <h1>{t.title}</h1>
      <div
        className="report-panel overflow-x-auto"
        tabIndex={0}
        role="region"
        aria-label={t.window}
      >
        <table>
          <caption>{t.window}</caption>
          <thead>
            <tr>
              <th scope="col">{t.day}</th>
              {labels.map((label) => (
                <th key={label} scope="col">
                  {label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {days.map(({ day, ...counts }) => (
              <tr key={day}>
                <th scope="row">
                  <time dateTime={day}>
                    <bdi>{day}</bdi>
                  </time>
                </th>
                {columns.map((key) => (
                  <td key={key}>{format.format(counts[key])}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <section className="report-panel">
        <h2>{t.common}</h2>
        {questions.length ? (
          <ul>
            {questions.map(({ kind, phrase, count }) => (
              <li key={JSON.stringify([kind, phrase])}>
                {t[kind]}{" "}
                {phrase && (
                  <>
                    · <bdi>{phrase}</bdi>
                  </>
                )}{" "}
                · {format.format(count)}
              </li>
            ))}
          </ul>
        ) : (
          <p>{t.none}</p>
        )}
      </section>
    </main>
  );
}
