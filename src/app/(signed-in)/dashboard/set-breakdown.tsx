import { ar } from "@/lib/i18n";
import type { Report } from "@/server/reports";
export function SetBreakdown({ notes }: { notes: Report["notes"] }) {
  const sets = new Map<string, Map<string, number>>();
  for (const note of notes)
    for (const line of note.lines) {
      if (!line.mainSet || !line.piece) continue;
      const pieces = sets.get(line.mainSet) ?? new Map<string, number>();
      pieces.set(line.piece, (pieces.get(line.piece) ?? 0) + line.quantity);
      sets.set(line.mainSet, pieces);
    }
  if (!sets.size) return null;
  return (
    <section className="report-panel">
      <h2>{ar.productSet.components}</h2>
      {[...sets].map(([main, pieces]) => (
        <details key={main}>
          <summary>
            <bdi>{main}</bdi> ·{" "}
            {ar.productSet.pieces(
              [...pieces.values()].reduce((a, b) => a + b, 0),
            )}
          </summary>
          <table>
            <thead>
              <tr>
                <th>{ar.productSet.main}</th>
                <th>{ar.productSet.part}</th>
                <th>{ar.notes.quantity}</th>
              </tr>
            </thead>
            <tbody>
              {[...pieces].map(([piece, count]) => (
                <tr key={piece}>
                  <td>
                    <bdi>{main}</bdi>
                  </td>
                  <td>
                    <bdi>{piece}</bdi>
                  </td>
                  <td>{count}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </details>
      ))}
    </section>
  );
}
