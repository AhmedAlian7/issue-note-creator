import { maxQuantity } from "./quantity";

export type SetComponent = {
  quantity: number;
  piece: { id: string; nameAr: string; active: boolean };
};
export type SetCatalogue = ReadonlyMap<string, readonly SetComponent[]>;

export function expandSet(
  components: readonly SetComponent[],
  quantity: number,
  selection?: { include?: readonly string[]; exclude?: readonly string[] },
) {
  if (!components.length || !Number.isInteger(quantity) || quantity <= 0)
    return null;
  const selected = selection?.include
    ? selection.include.flatMap((id) =>
        components.filter((c) => c.piece.id === id),
      )
    : components.filter((c) => !selection?.exclude?.includes(c.piece.id));
  if (
    !selected.length ||
    (selection?.include && selected.length !== selection.include.length)
  )
    return null;
  const pieces = selected.map(({ piece, quantity: perSet }) => ({
    ...piece,
    quantity: selection?.include ? quantity : perSet * quantity,
  }));
  return pieces.every((piece) => piece.active && piece.quantity <= maxQuantity)
    ? pieces
    : null;
}

type MatchedLine = {
  productId: string | null;
  quantity: number | null;
  level: "GREEN" | "YELLOW" | "RED";
  spokenText: string;
  candidates: { id: string; nameAr: string; score: number }[];
};

export function expandMatchedSets<T extends MatchedLine>(
  lines: T[],
  sets: SetCatalogue,
  limit: number,
) {
  const expanded = lines.flatMap((line) => {
    const components =
      line.level === "GREEN" && line.productId
        ? sets.get(line.productId)
        : undefined;
    if (!components) return [line];
    const pieces = expandSet(components, line.quantity ?? 1);
    const setGroupId = crypto.randomUUID();
    return pieces
      ? pieces.map(({ id, nameAr, quantity }) => ({
          ...line,
          sourceSetId: line.productId,
          setGroupId,
          productId: id,
          quantity,
          spokenText: nameAr,
          candidates: [{ id, nameAr, score: 1 }],
        }))
      : [line];
  });
  return expanded.length <= limit ? expanded : lines;
}
