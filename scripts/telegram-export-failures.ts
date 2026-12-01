import "dotenv/config";
import { once } from "node:events";
import { db } from "../src/server/db";

try {
  let after = "";
  for (;;) {
    const rows = await db.$queryRaw<{ draftId: string }[]>`
      SELECT id AS "draftId", "startedAt", status, "originalMessage",
        "firstGuess", "finalResult", questions, "confirmedNoteId",
        "changed"
      FROM "TelegramDraftLog"
      WHERE id > ${after} AND
        ("questionCount" > 0 OR "changed")
      ORDER BY id LIMIT 200
    `;
    if (!rows.length) break;
    for (const row of rows) {
      if (!process.stdout.write(JSON.stringify(row) + "\n"))
        await once(process.stdout, "drain");
      after = row.draftId;
    }
  }
} catch {
  console.error("Telegram export failed. Check the database and migrations.");
  process.exitCode = 1;
} finally {
  await db.$disconnect();
}
