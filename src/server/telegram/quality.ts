import { zone } from "@/lib/report-config";
import { db } from "../db";
import { authorize, type Actor } from "../permissions";
import { cairoDay, shift } from "../reports/period";
import type { Question } from "./engine/model";

type Day = {
  day: string;
  messages: number;
  noQuestions: number;
  withQuestions: number;
  averageQuestions: number;
  web: number;
  telegram: number;
};

export async function telegramQuality(actor: Actor, now = new Date()) {
  authorize(actor, "telegram.quality");
  const today = cairoDay(now);
  const from = shift(today, -13);
  const [days, questions] = await Promise.all([
    db.$queryRaw<Day[]>`
      WITH bounds AS (
        SELECT (${from}::date::timestamp AT TIME ZONE ${zone}) AT TIME ZONE 'UTC' AS start,
               ((${today}::date + 1)::timestamp AT TIME ZONE ${zone}) AT TIME ZONE 'UTC' AS finish
      ), messages AS (
        SELECT (("receivedAt" AT TIME ZONE 'UTC') AT TIME ZONE ${zone})::date AS day,
               count(*)::int AS total
        FROM "TelegramUpdateLog", bounds
        WHERE kind = 'message' AND "receivedAt" >= start AND "receivedAt" < finish
        GROUP BY 1
      ), drafts AS (
        SELECT (("startedAt" AT TIME ZONE 'UTC') AT TIME ZONE ${zone})::date AS day,
               count(*) FILTER (WHERE status = 'CONFIRMED' AND "questionCount" = 0)::int AS clean,
               count(*) FILTER (WHERE "questionCount" > 0)::int AS questioned,
               avg("questionCount")::float AS average
        FROM "TelegramDraftLog", bounds
        WHERE "startedAt" >= start AND "startedAt" < finish
        GROUP BY 1
      ), notes AS (
        SELECT (("createdAt" AT TIME ZONE 'UTC') AT TIME ZONE ${zone})::date AS day,
               count(*) FILTER (WHERE "after"->>'source' = 'TELEGRAM')::int AS telegram,
               count(*) FILTER (WHERE COALESCE("after"->>'source', 'WEB') = 'WEB')::int AS web
        FROM "AuditLog", bounds
        WHERE action = 'confirm' AND entity = 'IssueNote'
          AND "createdAt" >= start AND "createdAt" < finish
        GROUP BY 1
      )
      SELECT day::text, coalesce(messages.total, 0) AS messages,
             coalesce(drafts.clean, 0) AS "noQuestions",
             coalesce(drafts.questioned, 0) AS "withQuestions",
             coalesce(drafts.average, 0) AS "averageQuestions",
             coalesce(notes.web, 0) AS web, coalesce(notes.telegram, 0) AS telegram
      FROM (SELECT ${from}::date + offset_days AS day FROM generate_series(0, 13) offset_days) dates
      LEFT JOIN messages USING (day) LEFT JOIN drafts USING (day) LEFT JOIN notes USING (day)
      ORDER BY day DESC
    `,
    db.$queryRaw<{ kind: Question["kind"]; phrase: string; count: number }[]>`
      SELECT question->>'kind' AS kind, question->>'phrase' AS phrase, count(*)::int
      FROM "TelegramDraftLog"
      CROSS JOIN LATERAL jsonb_array_elements(questions) AS question
      WHERE "startedAt" >= (${from}::date::timestamp AT TIME ZONE ${zone}) AT TIME ZONE 'UTC'
        AND "startedAt" < ((${today}::date + 1)::timestamp AT TIME ZONE ${zone}) AT TIME ZONE 'UTC'
      GROUP BY 1, 2 ORDER BY count(*) DESC, 1, 2 LIMIT 20
    `,
  ]);
  return { days, questions };
}
