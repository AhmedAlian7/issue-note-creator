"use client";
import { ActionButton } from "@/app/brand/submit-button";

import { useState, useRef, useEffect } from "react";
import { useRouter } from "next/navigation";
import { ar } from "@/lib/i18n";
import type { Picture } from "@/lib/images";
import {
  send,
  preparePicture,
  uploadPrepared,
  type SelectedPicture,
} from "./upload";
import "./pictures.css";
const t = ar.images;
function Thumbnail({
  picture,
  index,
}: {
  picture: SelectedPicture;
  index: number;
}) {
  const ref = useRef<HTMLImageElement>(null);
  useEffect(() => {
    if (!picture.file || !ref.current) return;
    const url = URL.createObjectURL(picture.file);
    ref.current.src = url;
    return () => URL.revokeObjectURL(url);
  }, [picture.file]);
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      ref={ref}
      loading="lazy"
      decoding="async"
      width="200"
      height="140"
      src={picture.url || undefined}
      alt={t.title + " " + (index + 1)}
    />
  );
}
export function PictureControls({
  id,
  rows,
  change,
  saving,
  onBusy,
  remaining = 3,
}: {
  id?: string;
  rows: SelectedPicture[];
  change: (rows: SelectedPicture[]) => void;
  saving: boolean;
  onBusy: (value: boolean) => void;
  remaining?: number;
}) {
  const router = useRouter();
  const [op, setOp] = useState("");
  const busy = !!op;
  const [error, setError] = useState("");
  const [progress, setProgress] = useState(0);
  const picker = useRef<HTMLInputElement>(null);
  const replacement = useRef<string | undefined>(undefined);
  async function run(key: string, work: () => Promise<void>) {
    if (busy || saving) return;
    setOp(key);
    onBusy(true);
    setProgress(0);
    setError("");
    try {
      await work();
    } catch (e) {
      setError(e instanceof Error ? e.message : t.failure);
    } finally {
      setOp("");
      onBusy(false);
      if (id) router.refresh();
    }
  }
  function upload(files: File[], replace?: string) {
    if (!files.length) return;
    if (files.length > (replace ? 1 : remaining - rows.length)) {
      setError(t.full);
      return;
    }
    void run(replace || "upload", async () => {
      const next = [...rows];
      for (const [i, file] of files.entries()) {
        const prepared = await preparePicture(file);
        if (!id) {
          const picture = { ...prepared, id: crypto.randomUUID(), url: "" };
          if (replace) next[next.findIndex((p) => p.id === replace)] = picture;
          else next.push(picture);
          change([...next]);
          continue;
        }
        change(
          await uploadPrepared(
            id,
            prepared.file,
            (n) => setProgress((i * 100 + n) / files.length),
            replace,
          ),
        );
      }
    });
  }
  function edit(
    data: { ids: string[] } | { remove: string },
    method: string,
    key?: string,
  ) {
    if (!id) {
      change(
        "remove" in data
          ? rows.filter((p) => p.id !== data.remove)
          : data.ids.map((key) => rows.find((p) => p.id === key)!),
      );
      setError("");
      return;
    }
    void run(
      key ?? ("remove" in data ? "remove" + data.remove : ""),
      async () =>
        change(
          await send<Picture[]>(
            "/api/products/" + id + "/images",
            data,
            method,
          ),
        ),
    );
  }
  function move(index: number, step: number) {
    const ids = rows.map((row) => row.id);
    ids.splice(index + step, 0, ...ids.splice(index, 1));
    edit({ ids }, "PATCH", "move" + index + ":" + step);
  }
  return (
    <fieldset className="picture-editor" disabled={busy || saving}>
      <legend>
        {t.title} ({rows.length + 3 - remaining}/3)
      </legend>
      <p>{t.hint}</p>
      {!id && <p>{t.onSave}</p>}
      <input
        hidden
        type="file"
        ref={picker}
        accept="image/jpeg,image/png,image/webp"
        aria-label={t.select}
        multiple
        onChange={(e) => {
          upload(Array.from(e.target.files ?? []), replacement.current);
          e.target.value = "";
        }}
      />
      {rows.length < remaining && (
        <ActionButton
          busy={op === "upload"}
          pendingLabel={id ? ar.pending.upload : ar.pending.prepare}
          type="button"
          className="picture-drop secondary"
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => {
            e.preventDefault();
            upload(Array.from(e.dataTransfer.files));
          }}
          onClick={() => {
            replacement.current = undefined;
            picker.current?.click();
          }}
        >
          {t.select}
        </ActionButton>
      )}
      {rows.map((p, i) => (
        <div className="picture-item" key={p.id}>
          <Thumbnail picture={p} index={i} />
          <bdi>
            {p.width} × {p.height}
          </bdi>
          {Math.max(p.width, p.height) < 800 && <strong>{t.low}</strong>}
          <div className="tools">
            <ActionButton
              busy={op === "move" + i + ":-1"}
              pendingLabel={ar.pending.save}
              type="button"
              className="secondary"
              disabled={!i}
              onClick={() => move(i, -1)}
            >
              {t.earlier}
            </ActionButton>
            <ActionButton
              busy={op === "move" + i + ":1"}
              pendingLabel={ar.pending.save}
              type="button"
              className="secondary"
              disabled={i === rows.length - 1}
              onClick={() => move(i, 1)}
            >
              {t.later}
            </ActionButton>
            <ActionButton
              busy={op === p.id}
              pendingLabel={id ? ar.pending.upload : ar.pending.prepare}
              type="button"
              className="secondary"
              onClick={() => {
                replacement.current = p.id;
                picker.current?.click();
              }}
            >
              {t.replace}
            </ActionButton>
            <ActionButton
              busy={op === "remove" + p.id}
              pendingLabel={ar.pending.remove}
              type="button"
              className="secondary"
              onClick={() => {
                if (!id || window.confirm(t.sure))
                  edit({ remove: p.id }, "DELETE");
              }}
            >
              {t.remove}
            </ActionButton>
          </div>
        </div>
      ))}
      {busy && id && !op.startsWith("move") && !op.startsWith("remove") && (
        <progress max={100} value={progress} aria-label={t.progress} />
      )}
      {error && <p role="alert">{error}</p>}
    </fieldset>
  );
}
export function AliasSuggestions() {
  const [names, setNames] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  return (
    <div className="picture-aliases">
      <ActionButton
        busy={busy}
        pendingLabel={ar.pending.suggest}
        type="button"
        className="secondary"
        disabled={busy}
        onClick={async (e) => {
          const field = e.currentTarget.form?.elements.namedItem(
            "displayName",
          ) as HTMLInputElement;
          if (!field.reportValidity()) return;
          setBusy(true);
          setError("");
          setNames([]);
          try {
            setNames(
              await send<string[]>("/api/products/suggest", {
                displayName: field.value,
              }),
            );
          } catch {
            setError(t.noAi);
          } finally {
            setBusy(false);
          }
        }}
      >
        {t.suggest}
      </ActionButton>
      {error && <p role="alert">{error}</p>}
      {names.length > 0 && (
        <>
          {names.map((name, i) => (
            <input
              key={i}
              aria-label={ar.spokenNames + " " + (i + 1)}
              value={name}
              maxLength={180}
              onChange={(e) =>
                setNames(names.map((v, j) => (i === j ? e.target.value : v)))
              }
            />
          ))}
          <div className="tools">
            <button
              type="button"
              onClick={(e) => {
                const field = e.currentTarget.form?.elements.namedItem(
                  "aliases",
                ) as HTMLInputElement;
                field.value = [
                  ...new Set(
                    [...field.value.split(/[,،]/), ...names]
                      .map((n) => n.trim())
                      .filter(Boolean),
                  ),
                ].join("، ");
                setNames([]);
              }}
            >
              {t.accept}
            </button>
            <button
              type="button"
              className="secondary"
              onClick={() => setNames([])}
            >
              {t.reject}
            </button>
          </div>
        </>
      )}
    </div>
  );
}
