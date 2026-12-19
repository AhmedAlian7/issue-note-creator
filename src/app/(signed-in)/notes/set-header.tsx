import { ar } from "@/lib/i18n";
import { expandSet } from "@/lib/product-sets";
import { parseNumericQuantity } from "@/lib/quantity";
import type { Line, Product } from "../voice/review-model";
import { useState } from "react";

const t = ar.productSet;
export function SetHeader({
  showRecipient,
  lines,
  group,
  set,
  products,
  update,
}: {
  showRecipient: boolean;
  lines: Line[];
  group: string;
  set: Product;
  products: Map<string, Product>;
  update: (next: Line[]) => void;
}) {
  const [editing, setEditing] = useState<string>();
  const members = lines.filter((l) => l.setGroupId === group);
  const first = members[0];
  const components = set.components ?? [];
  const missing = components.filter(
    (c) => c.piece.active && !lines.some((l) => l.productId === c.piece.id),
  );
  const defaults = new Map(components.map((c) => [c.piece.id, c.quantity]));
  const ratio = first.quantity / (defaults.get(first.productId!) ?? 1);
  const count =
    Number.isInteger(ratio) &&
    members.every((l) => l.quantity === ratio * defaults.get(l.productId!)!)
      ? ratio
      : null;
  const recipient = members.every(
    (l) => l.recipientName === first.recipientName,
  )
    ? (first.recipientName ?? "")
    : "";
  const canCollapse =
    count !== null &&
    count > 0 &&
    members.length === components.length &&
    new Set(members.map((l) => l.productId)).size === components.length &&
    members.every(
      (l) =>
        l.level !== "RED" &&
        l.level !== "YELLOW" &&
        l.remarks === first.remarks &&
        l.redRemark === first.redRemark &&
        (l.recipientName ?? "") === (first.recipientName ?? ""),
    );
  function collapse() {
    if (!canCollapse) return;
    const line: Line = {
      ...first,
      productId: set.id,
      quantity: count,
      sourceSetId: null,
      setGroupId: null,
      spokenText: set.nameAr,
      candidates: [{ id: set.id, nameAr: set.nameAr, score: 1 }],
    };
    update(
      lines.flatMap((l) =>
        l === first ? [line] : l.setGroupId === group ? [] : [l],
      ),
    );
  }
  function rescale(text: string) {
    setEditing(text);
    const pieces = expandSet(components, parseNumericQuantity(text) ?? 0);
    if (!pieces) return;
    const quantities = new Map(pieces.map((p) => [p.id, p.quantity]));
    update(
      lines.map((l) =>
        l.setGroupId === group
          ? { ...l, quantity: quantities.get(l.productId!) ?? l.quantity }
          : l,
      ),
    );
  }
  function restore(id: string) {
    const piece = products.get(id);
    const expanded = expandSet(components, count ?? 1);
    const at = components.findIndex((c) => c.piece.id === id);
    if (!piece || !expanded || at < 0 || lines.length >= 500) return;
    const next = [...lines];
    const following = members.find(
      (l) => components.findIndex((c) => c.piece.id === l.productId) > at,
    );
    next.splice(
      following ? lines.indexOf(following) : lines.indexOf(members.at(-1)!) + 1,
      0,
      {
        key: crypto.randomUUID(),
        productId: id,
        sourceSetId: set.id,
        setGroupId: group,
        spokenText: piece.nameAr,
        quantity: expanded[at].quantity,
        recipientName: recipient,
        level: "GREEN",
        remarks: ar.notes.defaultRemarks,
        redRemark: false,
      },
    );
    update(next);
  }
  return (
    <section className="set-header">
      <h3>
        <bdi>{set.nameAr}</bdi> · {t.pieces(members.length)}
      </h3>
      <div className="tools">
        <label>
          {t.count}
          <input
            inputMode="numeric"
            value={editing ?? count ?? ""}
            onChange={(e) => rescale(e.target.value)}
            onBlur={() => setEditing(undefined)}
          />
        </label>
        {showRecipient && (
          <label>
            {t.groupRecipient}
            <input
              value={recipient}
              maxLength={300}
              onChange={(e) =>
                update(
                  lines.map((l) =>
                    l.setGroupId === group
                      ? { ...l, recipientName: e.target.value }
                      : l,
                  ),
                )
              }
            />
          </label>
        )}
        {!!missing.length && (
          <label>
            {t.restore}
            <select
              value=""
              disabled={lines.length >= 500}
              onChange={(e) => restore(e.target.value)}
            >
              <option value="" disabled>
                {t.chooseMissing}
              </option>
              {missing.map((c) => (
                <option key={c.piece.id} value={c.piece.id}>
                  {products.get(c.piece.id)?.nameAr}
                </option>
              ))}
            </select>
          </label>
        )}
        {canCollapse && (
          <button type="button" className="secondary" onClick={collapse}>
            {t.collapse}
          </button>
        )}
        <button
          className="secondary"
          onClick={() => update(lines.filter((l) => l.setGroupId !== group))}
        >
          {t.removeGroup}
        </button>
      </div>
    </section>
  );
}
