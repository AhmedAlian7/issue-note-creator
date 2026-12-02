import { ar } from "@/lib/i18n";

export class CommandError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
  }
}

export async function command(
  payload: object,
): Promise<{ id: string; updatedAt?: string }> {
  const res = await fetch("/api/warehouse", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  if (!res.ok)
    throw new CommandError(
      (await res.json().catch(() => null))?.error || ar.notes.error,
      res.status,
    );
  return res.json();
}
