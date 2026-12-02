export const maxQuantity = 2147483647;

// Keep decimals and fractions together when tokenizing Arabic and Latin digits.
export const quantityToken = String.raw`[+−-]?(?:\p{Nd}+(?:(?:[.٫]+|[ \t]*[/⁄][ \t]*)\p{Nd}+)*|[.٫]\p{Nd}+)`;
const numericQuantity = /^[+-]?(?:\d+(?:\.\d+|[ \t]*\/[ \t]*\d+)?|\.\d+)$/u;

export function parseNumericQuantity(text: string) {
  const normalized = text
    .normalize("NFKC")
    .trim()
    .replace(/[٠-٩۰-۹]/gu, (digit) => String(digit.charCodeAt(0) & 15))
    .replace("٫", ".")
    .replace("⁄", "/")
    .replace("−", "-");
  if (!numericQuantity.test(normalized)) return null;
  const [numerator, denominator = 1] = normalized.split("/").map(Number);
  if (!Number.isFinite(denominator)) return null;
  const value = numerator / denominator;
  return value >= -2147483648 && value <= maxQuantity ? value : null;
}
