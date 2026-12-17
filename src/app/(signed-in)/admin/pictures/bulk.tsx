"use client";
import { ActionButton } from "@/app/brand/submit-button";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { matchFile, type ImportProduct, type CsvRow } from "@/lib/images";
import { ar } from "@/lib/i18n";
import { uploadFile, send } from "@/app/pictures/upload";
import "@/app/pictures/pictures.css";
const t = ar.images;
type Selection = {
  file: File;
  productId: string;
  status: "none" | "ambiguous" | "matched" | "done" | "failed" | "skipped";
  error?: string;
};
type Preview = { rows: CsvRow[]; hash: string };
export function Bulk({
  products,
  available,
}: {
  products: ImportProduct[];
  available: boolean;
}) {
  const router = useRouter();
  const [csv, setCsv] = useState("");
  const [preview, setPreview] = useState<Preview>();
  const [items, setItems] = useState<Selection[]>([]);
  const [working, setBusy] = useState<"csv" | "upload" | "preview" | null>(
    null,
  );
  const [refreshing, refreshCatalog] = useTransition();
  const busy = !!working || refreshing;
  const [message, setMessage] = useState("");
  const [progress, setProgress] = useState(0);
  async function processCsv(file?: File) {
    setBusy(file ? "preview" : "csv");
    setMessage("");
    try {
      if (file && file.size > 1000000) throw Error(t.csvInvalid);
      const content = file ? await file.text() : csv;
      const result = await send<Preview>("/api/products/import", {
        csv: content,
        approval: file ? undefined : preview?.hash,
      });
      if (file) {
        setCsv(content);
        setPreview(result);
      } else {
        setPreview(undefined);
        setItems([]);
        refreshCatalog(() => {
          router.refresh();
          setMessage(ar.saved + " · " + result.rows.length);
        });
      }
    } catch (e) {
      setMessage(e instanceof Error ? e.message : t.failure);
    } finally {
      setBusy(null);
    }
  }
  function select(files: File[]) {
    setProgress(0);
    setItems(
      files.map((file) => {
        const found = matchFile(file.name, products);
        return {
          file,
          productId: found.length === 1 ? found[0].id : "",
          status:
            found.length === 1
              ? "matched"
              : found.length
                ? "ambiguous"
                : "none",
        };
      }),
    );
  }
  async function upload() {
    setBusy("upload");
    setProgress(0);
    const result = [...items];
    for (const [i, item] of items.entries()) {
      if (item.status !== "done") {
        try {
          if (item.productId)
            await uploadFile(item.productId, item.file, (n) =>
              setProgress((i + n / 100) / items.length),
            );
          result[i] = {
            ...item,
            status: item.productId ? "done" : "skipped",
            error: undefined,
          };
        } catch (e) {
          result[i] = {
            ...item,
            status: "failed",
            error: e instanceof Error ? e.message : t.failure,
          };
        }
      }
      setItems([...result]);
      setProgress((i + 1) / items.length);
    }
    setBusy(null);
    refreshCatalog(() => router.refresh());
  }
  return (
    <div className="picture-bulk">
      <section>
        <h2>{t.csv}</h2>
        <p>{t.format}</p>
        <input
          aria-label={t.csv}
          disabled={busy}
          type="file"
          accept=".csv,text/csv"
          onChange={(e) => {
            setPreview(undefined);
            const file = e.target.files?.[0];
            if (file) void processCsv(file);
            e.target.value = "";
          }}
        />
        {working === "preview" && <p role="status">{ar.pending.action}</p>}
        {preview && (
          <>
            <table>
              <caption>{t.preview}</caption>
              <thead>
                <tr>
                  {[ar.printName, ar.spokenNames, t.file, t.action].map(
                    (label) => (
                      <th key={label}>{label}</th>
                    ),
                  )}
                </tr>
              </thead>
              <tbody>
                {preview.rows.map((row) => (
                  <tr key={row.displayName}>
                    <td data-label={ar.printName}>
                      <bdi>{row.displayName}</bdi>
                    </td>
                    <td data-label={ar.spokenNames}>
                      {row.aliases.join("، ")}
                    </td>
                    <td data-label={t.file}>
                      <bdi>{row.pictureFileName}</bdi>
                    </td>
                    <td data-label={t.action}>{t[row.action]}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <ActionButton
              busy={working === "csv"}
              pendingLabel={ar.pending.save}
              disabled={busy}
              onClick={() => processCsv()}
            >
              {t.import}
            </ActionButton>
          </>
        )}
        <output>{message}</output>
      </section>
      <section>
        <h2>{t.title}</h2>
        {!available ? (
          <p>{t.disabled}</p>
        ) : (
          <>
            <p>{t.hint}</p>
            <input
              disabled={busy}
              aria-label={t.select}
              type="file"
              multiple
              accept="image/png,image/jpeg,image/webp"
              onChange={(e) => {
                select(Array.from(e.target.files ?? []));
                e.target.value = "";
              }}
            />
            {!!items.length && (
              <>
                <table>
                  <caption>{t.preview}</caption>
                  <thead>
                    <tr>
                      <th>{t.filename}</th>
                      <th>{t.choose}</th>
                      <th>{t.result}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {items.map((item, i) => (
                      <tr key={i}>
                        <td data-label={t.filename}>
                          <bdi>{item.file.name}</bdi>
                        </td>
                        <td data-label={t.choose}>
                          <select
                            aria-label={t.choose + " " + item.file.name}
                            disabled={busy || item.status === "done"}
                            value={item.productId}
                            onChange={(e) => {
                              setProgress(0);
                              setItems(
                                items.map((v, j) =>
                                  i === j
                                    ? {
                                        file: v.file,
                                        productId: e.target.value,
                                        status: e.target.value
                                          ? "matched"
                                          : "skipped",
                                      }
                                    : v,
                                ),
                              );
                            }}
                          >
                            <option value="">{t.skip}</option>
                            {products.map((p) => (
                              <option key={p.id} value={p.id}>
                                {p.displayName} ({p.count}/3)
                              </option>
                            ))}
                          </select>
                        </td>
                        <td data-label={t.result}>
                          {t[item.status]} {item.error}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                <ActionButton
                  busy={working === "upload"}
                  pendingLabel={ar.pending.upload}
                  disabled={
                    busy ||
                    !items.some((i) => i.productId && i.status !== "done")
                  }
                  onClick={upload}
                >
                  {t.upload}
                </ActionButton>
                <span>
                  {items.filter((item) => item.status === "done").length} /{" "}
                  {items.length} · {Math.round(progress * 100)}%
                </span>
                <progress aria-label={t.progress} value={progress} max={1} />
                {progress === 1 && (
                  <output>
                    {(["done", "failed", "skipped"] as const)
                      .map(
                        (status) =>
                          t[status] +
                          " " +
                          items.filter((i) => i.status === status).length,
                      )
                      .join(" · ")}
                  </output>
                )}
              </>
            )}
          </>
        )}
      </section>
    </div>
  );
}
