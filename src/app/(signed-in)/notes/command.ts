import { ar } from "@/lib/i18n";

export class CommandError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly nextNumber?: number,
  ) {
    super(message);
  }
}

type NoteResult = { id: string; updatedAt?: string };
type CounterResult = { nextNumber: number };

export function command(payload: {
  action: "nextNumber";
}): Promise<CounterResult>;
export function command(payload: {
  action: "suggestPrintName";
  spokenText: string;
}): Promise<{ nameEn: string }>;
export function command(payload: object): Promise<NoteResult>;
export async function command(
  payload: object,
): Promise<NoteResult | CounterResult | { nameEn: string }> {
  const res = await fetch("/api/warehouse", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    const problem = await res.json().catch(() => null);
    throw new CommandError(
      problem?.error || ar.notes.error,
      res.status,
      problem?.nextNumber,
    );
  }
  return res.json();
}
