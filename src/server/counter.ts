import { Prisma } from "@/generated/prisma/client";
import { customNoteNumber } from "@/lib/inputs";
import { db } from "./db";

export class NoteNumberTaken extends Error {}

export class NoteNumberTooLow extends Error {
  constructor(readonly nextNumber: number) {
    super();
  }
}

export async function nextNoteNumber(
  client: Prisma.TransactionClient = db,
  lock = false,
) {
  const [counter] = await client.$queryRaw<{ number: number }[]>`
    SELECT COALESCE("nextNumber",
      (SELECT (value #>> '{}')::integer FROM "Setting" WHERE key = 'numberingStart'),
      973) AS number
    FROM "NoteCounter" WHERE id = 1 ${lock ? Prisma.sql`FOR UPDATE` : Prisma.empty}`;
  if (!counter || counter.number < 1) throw new Error("Invalid note counter");
  return counter.number;
}

export async function allocateNumber(
  tx: Prisma.TransactionClient,
  requested?: number,
) {
  // Custom and automatic assignments share this lock through issuance.
  const next = await nextNoteNumber(tx, true);

  if (requested !== undefined) {
    customNoteNumber.parse(requested);
    if (requested <= next) throw new NoteNumberTooLow(next);
    const used = await tx.issueNote.findFirst({
      where: { number: requested },
      select: { id: true },
    });
    if (used) throw new NoteNumberTaken();
    await tx.noteCounter.update({
      where: { id: 1 },
      data: { nextNumber: requested + 1 },
    });
    return requested;
  }

  const [row] = await tx.$queryRaw<{ number: number }[]>`
    WITH RECURSIVE candidates(number) AS (
      SELECT ${next}::integer
      UNION ALL
      SELECT candidate.number + 1
      FROM candidates AS candidate
      WHERE candidate.number < 2147483647
        AND EXISTS (SELECT 1 FROM "IssueNote" WHERE number = candidate.number)
    )
    UPDATE "NoteCounter" SET "nextNumber" = available.number + 1
    FROM (SELECT max(number) AS number FROM candidates) AS available
    WHERE id = 1 AND available.number < 2147483647
    RETURNING available.number`;
  if (!row) throw new Error("Note counter exhausted");
  return row.number;
}
