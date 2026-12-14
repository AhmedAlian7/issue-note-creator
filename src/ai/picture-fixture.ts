import { fallbackSelections } from "./set-selection";
import { match, normalize } from "./matching";
import { parseQuantity } from "./quantity";
import type { Catalog, Extraction } from "./contracts";

// Deterministic provider for the website's Arabic transcripts and typed examples.
export function pictureFixture(text: string, catalog: Catalog): Extraction {
  if (catalog.products.some((p) => p.kind === "SET"))
    return fallbackSelections(text, catalog);
  const customer = catalog.customers.find((c) =>
    [c.nameAr, ...c.aliases].some(
      (name) => normalize(text.split(/[\s،,]/)[0]) === normalize(name),
    ),
  );
  const customerText = customer ? text.split(/[\s،,]/)[0] : "";
  const lines = text
    .slice(customerText.length)
    .split(/[\n،,]+/)
    .map((s) => s.trim())
    .filter(Boolean)
    .map((raw) => {
      const recipient = raw.match(
        /(?:\s*[-–—]\s+|\s+(?:للعميل\s+|باسم\s+|لـ?\s*))(.+)$/u,
      );
      const parts = raw.slice(0, recipient?.index).trim().split(/\s+/);
      let quantityText = null;
      if (parts.length > 1) {
        if (parseQuantity(parts[0])) quantityText = parts.shift()!;
        else if (parseQuantity(parts.at(-1)!)) quantityText = parts.pop()!;
      }
      const spokenText = parts.join(" ");
      const { id, confidence } = match(spokenText, undefined, catalog.products);
      return {
        spokenText,
        productId: id,
        quantityText,
        quantity: parseQuantity(quantityText ?? "") ?? 1,
        recipientName: recipient?.[1].trim() || null,
        remarks: null,
        confidence,
      };
    });
  return { customerText, customerId: customer?.id ?? null, lines };
}
