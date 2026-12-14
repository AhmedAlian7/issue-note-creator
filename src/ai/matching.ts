import { defaults, type Entry } from "./contracts";

export function normalizeArabic(text: string) {
  return text
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[\p{M}ـ]/gu, "")
    .replace(/[أإآٱ]/g, "ا")
    .replace(/[ىی]/g, "ي")
    .replace(/ة/g, "ه")
    .replace(/[٠-٩۰-۹]/g, (c) => String(c.charCodeAt(0) & 15))
    .replace(/[ھہۃ]/g, "ه");
}
export function words(text: string) {
  return normalizeArabic(text).match(/[\p{L}\p{N}]+/gu) ?? [];
}
export function normalize(text: string) {
  return words(text)
    .map((w) => w.replace(/^ال/u, ""))
    .join("");
}
function similarity(a: string, b: string) {
  if (!a || !b) return 0;
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const next = [i];
    for (let j = 1; j <= b.length; j++)
      next[j] = Math.min(
        next[j - 1] + 1,
        prev[j] + 1,
        prev[j - 1] + Number(a[i - 1] !== b[j - 1]),
      );
    prev = next;
  }
  return 1 - prev[b.length] / Math.max(a.length, b.length);
}
export function match(
  text: string,
  proposed: string | null | undefined,
  entries: Entry[],
  limits = defaults,
  variants: string[] = [],
) {
  const spoken = [normalize(text), ...variants.map(normalize)];
  const candidates = entries
    .map(({ id, nameAr, nameEn, aliases }) => ({
      id,
      nameAr: nameEn ?? nameAr,
      score: Math.max(
        ...[nameAr, ...(nameEn ? [nameEn] : []), ...aliases].map((n) =>
          Math.max(...spoken.map((s) => similarity(s, normalize(n)))),
        ),
      ),
    }))
    .sort((a, b) => b.score - a.score || a.id.localeCompare(b.id))
    .slice(0, 3);
  const best = candidates[0];
  // Deterministic parsing has no model proposal.
  const proposal = proposed === undefined ? best?.id : proposed;
  const confidence = best?.score ?? 0;
  const accepted =
    !!best &&
    entries.some((e) => e.id === proposal) &&
    confidence >= limits.yellow;
  const level: "RED" | "GREEN" | "YELLOW" = !accepted
    ? "RED"
    : confidence >= limits.green &&
        best.id === proposal &&
        candidates[1]?.score !== confidence
      ? "GREEN"
      : "YELLOW";
  return {
    id: accepted ? best.id : null,
    confidence,
    level,
    unmatched: !accepted,
    candidates,
  };
}
