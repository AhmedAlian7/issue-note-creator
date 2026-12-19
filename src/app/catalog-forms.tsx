"use client";
import { ActionButton, InlineFeedback } from "@/app/brand/submit-button";
import { normalizeArabic } from "@/lib/note-filters";
import { AliasSuggestions, PictureControls } from "./pictures/controls";
import { uploadPrepared, type SelectedPicture } from "./pictures/upload";
import type { Picture } from "@/lib/images";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { ar } from "@/lib/i18n";
import type { NoteTemplate, Role } from "@/generated/prisma/enums";
export type Entity = "product" | "customer" | "user";
type RecordFields = {
  singleLineSet?: boolean;
  defaultCustomerId?: string | null;
  id: string;
  defaultTemplate?: NoteTemplate;
  displayName?: string | null;
  name?: string;
  nameAr?: string;
  username?: string;
  role?: Role;
  aliases?: string[];
  category?: string | null;
  defaultDestination?: string | null;
  whatsappGroupName?: string | null;
  components?: { pieceId: string; quantity: number }[];
};
type Piece = {
  defaultCustomerId?: string | null;
  id: string;
  displayName: string;
  aliases?: string[];
  thumbnail?: string;
};
function useMutation() {
  const router = useRouter();
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  async function submit(
    command: object,
    afterSave?: (id: string) => Promise<void>,
    retryId?: string,
  ) {
    setBusy(true);
    setMessage("");
    try {
      const result = retryId
        ? null
        : await fetch("/api/warehouse", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ action: "catalog", command }),
          });
      if (result?.status === 401) {
        router.push("/login");
        return false;
      }
      if (result && !result.ok) {
        setMessage(
          result.status === 403
            ? ar.denied
            : result.status === 400
              ? ar.invalid
              : ((await result.json().catch(() => null))?.error ?? ar.conflict),
        );
        return false;
      }
      if (afterSave) {
        const id = retryId ?? (await result?.json()).id;
        try {
          await afterSave(id);
        } catch (error) {
          setMessage(
            ar.images.retry +
              " " +
              (error instanceof Error ? error.message : ar.images.failure),
          );
          return false;
        }
      }
      setMessage(ar.saved);
      router.refresh();
      return true;
    } catch {
      setMessage(ar.conflict);
      return false;
    } finally {
      setBusy(false);
    }
  }
  return { submit, busy, message };
}
// Keep unsaved changes when a row is collapsed after the first edit.
export function EditCatalogRow(
  props: React.ComponentProps<typeof CatalogForm>,
) {
  const [opened, setOpened] = useState(false);
  return (
    <details
      onToggle={(event) => {
        if (event.currentTarget.open) setOpened(true);
      }}
    >
      <summary>{ar.edit}</summary>
      {opened && <CatalogForm {...props} />}
    </details>
  );
}
export function CatalogForm({
  entity,
  customers,
  row,
  existing = [],
  canSuggest = false,
  inlinePiece = false,
  initialName,
  copy,
  onCreated,
  pieces,
  initialPictures = [],
  available = false,
  requirePin = false,
}: {
  entity: Entity;
  customers?: { id: string; nameAr: string; active: boolean }[];
  row?: RecordFields;
  inlinePiece?: boolean;
  existing?: Piece[];
  canSuggest?: boolean;
  initialName?: string;
  copy?: Piece;
  onCreated?: (piece: Piece) => void;
  pieces?: Piece[];
  initialPictures?: Picture[];
  available?: boolean;
  requirePin?: boolean;
}) {
  const { submit, busy, message } = useMutation();
  const [pictures, setPictures] = useState<SelectedPicture[]>(initialPictures);
  const [preparing, setPreparing] = useState(false);
  const [progress, setProgress] = useState<number>();
  const [partial, setPartial] = useState<{ id: string; uploaded: number }>();
  const uploaded = partial?.uploaded ?? 0;
  const [typed, setTyped] = useState(
    initialName ?? copy?.displayName ?? row?.displayName ?? "",
  );
  const similar = existing.filter(
    (p) =>
      p.id !== row?.id &&
      normalizeArabic(typed) &&
      [p.displayName, ...(p.aliases ?? [])].some(
        (label) => normalizeArabic(label) === normalizeArabic(typed),
      ),
  );
  async function savePictures(id: string) {
    let thumbnail: string | undefined;
    try {
      for (const [i, picture] of pictures.entries()) {
        setProgress(0);
        try {
          const rows = await uploadPrepared(id, picture.file!, setProgress);
          thumbnail = rows[0]?.url;
        } catch (error) {
          setPartial({ id, uploaded: uploaded + i });
          setPictures(pictures.slice(i));
          throw error;
        }
      }
      setPartial(undefined);
      setPictures([]);
      return thumbnail;
    } finally {
      setProgress(undefined);
    }
  }
  const product = entity === "product";
  const [inline, setInline] = useState<{ index: number; copy?: Piece }>();
  const [created, setCreated] = useState<Piece[]>([]);
  const availablePieces = [
    ...(pieces ?? []),
    ...created.filter((c) => !pieces?.some((p) => p.id === c.id)),
  ];
  const [drag, setDrag] = useState<number>();
  const [components, setComponents] = useState(
    row?.components?.length ? row.components : [{ pieceId: "", quantity: 1 }],
  );
  function move(from: number, to: number) {
    const next = [...components];
    next.splice(to, 0, ...next.splice(from, 1));
    setComponents(next);
  }
  return (
    <>
      <form
        className="fields"
        onSubmit={async (e) => {
          e.preventDefault();
          if (busy || preparing) return;
          const form = e.currentTarget;
          const fields = Object.fromEntries(new FormData(form));
          const data =
            entity === "user"
              ? { ...fields, pin: fields.pin || undefined }
              : {
                  ...fields,
                  ...(product && customers
                    ? { defaultCustomerId: fields.defaultCustomerId || null }
                    : {}),
                  aliases: String(fields.aliases)
                    .split(/[,،\n]/)
                    .map((v) => v.trim())
                    .filter(Boolean),
                };
          if (
            (await submit(
              {
                kind: entity,
                id: row?.id ?? partial?.id,
                fields: pieces
                  ? {
                      ...data,
                      singleLineSet: fields.singleLineSet === "single",
                      components: components.map(({ pieceId, quantity }) => ({
                        pieceId,
                        quantity,
                      })),
                    }
                  : data,
              },
              product && !row && !pieces
                ? async (id) => {
                    const thumbnail = await savePictures(id);
                    onCreated?.({
                      id,
                      thumbnail,
                      defaultCustomerId:
                        String(fields.defaultCustomerId ?? "") || null,
                      displayName: String(fields.displayName).trim(),
                      aliases: String(fields.aliases).split(/[,،]/),
                    });
                  }
                : undefined,
              partial?.id,
            )) &&
            !row
          ) {
            form.reset();
            setTyped(initialName ?? "");
            setComponents([{ pieceId: "", quantity: 1 }]);
          }
        }}
      >
        <fieldset disabled={busy} className="catalog-fields">
          <label>
            {product ? ar.printName : ar.name}
            <input
              readOnly={!!partial}
              dir="auto"
              onChange={(e) => setTyped(e.target.value)}
              name={
                entity === "user" ? "name" : product ? "displayName" : "nameAr"
              }
              required
              maxLength={180}
              defaultValue={
                row?.name ??
                row?.nameAr ??
                row?.displayName ??
                copy?.displayName ??
                initialName
              }
            />
          </label>
          {product && <small>{ar.nameHint}</small>}
          {similar.length > 0 && (
            <p role="status">
              {ar.similar} ·{" "}
              {similar.slice(0, 3).map((p) => (
                <bdi key={p.id}>{p.displayName} </bdi>
              ))}
            </p>
          )}
        </fieldset>
        {entity === "user" ? (
          <>
            <label>
              {ar.username}
              <input
                name="username"
                autoComplete="off"
                dir="ltr"
                required
                defaultValue={row?.username}
              />
            </label>
            {(row || requirePin) && (
              <label>
                {requirePin && !row ? ar.pin : ar.pinOptional}
                <input
                  type="password"
                  name="pin"
                  inputMode="numeric"
                  autoComplete="new-password"
                  required={requirePin && !row}
                  minLength={4}
                  maxLength={6}
                />
              </label>
            )}
            <label>
              {ar.role}
              <select name="role" defaultValue={row?.role ?? "KEEPER"}>
                {(["KEEPER", "ADMIN", "OWNER"] as const).map((role) => (
                  <option key={role} value={role}>
                    {ar[role]}
                  </option>
                ))}
              </select>
            </label>
          </>
        ) : (
          <>
            <label>
              {product ? ar.spokenNames : ar.aliases}
              <input
                name="aliases"
                dir="auto"
                readOnly={!!partial}
                defaultValue={
                  (row?.aliases ?? copy?.aliases)?.join("، ") ??
                  (initialName && onCreated ? initialName : "")
                }
              />
            </label>
            {entity === "product" ? (
              <>
                {canSuggest && <AliasSuggestions />}
                {customers && (
                  <label>
                    {ar.defaultCustomer}
                    <select
                      name="defaultCustomerId"
                      disabled={!!partial}
                      defaultValue={row?.defaultCustomerId ?? ""}
                    >
                      <option value="">{ar.noDefaultCustomer}</option>
                      {customers
                        .filter((c) => c.active)
                        .map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.nameAr}
                          </option>
                        ))}
                    </select>
                  </label>
                )}
                {pieces ? (
                  <>
                    <small>{ar.productSet.hint}</small>
                    <label>
                      {ar.productSet.defaultLayout}
                      <select
                        name="singleLineSet"
                        defaultValue={
                          row?.singleLineSet ? "single" : "separate"
                        }
                      >
                        <option value="separate">
                          {ar.productSet.separate}
                        </option>
                        <option value="single">{ar.productSet.single}</option>
                      </select>
                    </label>
                  </>
                ) : (
                  <>
                    {" "}
                    {available ? (
                      <PictureControls
                        id={row?.id}
                        remaining={3 - uploaded}
                        saving={busy}
                        onBusy={setPreparing}
                        rows={pictures}
                        change={setPictures}
                      />
                    ) : (
                      <p>{ar.images.disabled}</p>
                    )}
                    {progress !== undefined && (
                      <progress
                        max={100}
                        value={progress}
                        aria-label={ar.images.progress}
                      />
                    )}
                  </>
                )}
                <label>
                  {ar.category}
                  <input
                    name="category"
                    readOnly={!!partial}
                    defaultValue={row?.category ?? ""}
                  />
                </label>
              </>
            ) : (
              <>
                <label>
                  {ar.defaultTemplate}
                  <select
                    name="defaultTemplate"
                    defaultValue={row?.defaultTemplate ?? "ARABIC_STANDARD"}
                  >
                    {Object.entries(ar.templates).map(([key, label]) => (
                      <option key={key} value={key}>
                        {label}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  {ar.destination}
                  <input
                    name="defaultDestination"
                    defaultValue={row?.defaultDestination ?? ""}
                  />
                </label>
                <label>
                  {ar.whatsapp}
                  <input
                    name="whatsappGroupName"
                    defaultValue={row?.whatsappGroupName ?? ""}
                  />
                </label>
              </>
            )}
          </>
        )}
        {pieces && (
          <fieldset className="fields">
            <legend>{ar.productSet.components}</legend>
            {components.map((component, index) => (
              <div
                className="tools set-piece"
                key={index}
                draggable
                onDragStart={() => setDrag(index)}
                onDragOver={(e) => {
                  if (drag !== undefined) e.preventDefault();
                }}
                onDragEnd={() => setDrag(undefined)}
                onDrop={(e) => {
                  e.preventDefault();
                  if (drag !== undefined) move(drag, index);
                  setDrag(undefined);
                }}
              >
                <>
                  <button
                    type="button"
                    className="secondary"
                    onClick={() => setInline({ index })}
                  >
                    {ar.productSet.newPiece}
                  </button>
                  <button
                    type="button"
                    className="secondary"
                    disabled={!component.pieceId || components.length >= 100}
                    onClick={() =>
                      setInline({
                        index,
                        copy: availablePieces.find(
                          (p) => p.id === component.pieceId,
                        ),
                      })
                    }
                  >
                    {ar.productSet.duplicate}
                  </button>
                  <button
                    type="button"
                    className="secondary"
                    disabled={!index}
                    onClick={() => move(index, index - 1)}
                  >
                    {ar.notes.up}
                  </button>
                  <button
                    type="button"
                    className="secondary"
                    disabled={index === components.length - 1}
                    onClick={() => move(index, index + 1)}
                  >
                    {ar.notes.down}
                  </button>
                </>
                <label>
                  {ar.productSet.piece}
                  <select
                    required
                    value={component.pieceId}
                    onChange={(e) =>
                      setComponents(
                        components.map((item, i) =>
                          i === index
                            ? { ...item, pieceId: e.target.value }
                            : item,
                        ),
                      )
                    }
                  >
                    <option value="">{ar.productSet.piece}</option>
                    {availablePieces.map((piece) => (
                      <option key={piece.id} value={piece.id}>
                        {piece.displayName}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  {ar.productSet.perSet}
                  <input
                    type="number"
                    required
                    min={1}
                    max={2147483647}
                    value={component.quantity || ""}
                    onChange={(e) =>
                      setComponents(
                        components.map((item, i) =>
                          i === index
                            ? { ...item, quantity: Number(e.target.value) }
                            : item,
                        ),
                      )
                    }
                  />
                </label>
                <button
                  type="button"
                  className="secondary"
                  disabled={components.length === 1}
                  onClick={() =>
                    setComponents(components.filter((_, i) => i !== index))
                  }
                >
                  {ar.notes.remove}
                </button>
              </div>
            ))}
            <button
              type="button"
              className="secondary"
              disabled={components.length >= 100}
              onClick={() =>
                setComponents([...components, { pieceId: "", quantity: 1 }])
              }
            >
              {ar.productSet.addPiece}
            </button>
          </fieldset>
        )}
        <ActionButton
          busy={busy}
          pendingLabel={
            progress !== undefined
              ? ar.pending.upload
              : product
                ? row
                  ? ar.pending.update
                  : ar.pending.add
                : ar.pending.save
          }
          disabled={preparing}
        >
          {partial
            ? ar.errors.retry
            : inlinePiece
              ? ar.productSet.savePiece
              : ar.save}
        </ActionButton>
        <InlineFeedback
          busy={busy}
          message={message}
          error={message !== ar.saved}
        />
      </form>
      {inline && (
        <dialog
          className="piece-dialog"
          aria-label={ar.productSet.newPiece}
          ref={(d) => {
            if (d && !d.open) d.showModal();
          }}
          onCancel={() => setInline(undefined)}
        >
          <h2>{ar.productSet.newPiece}</h2>
          <p>{ar.productSet.independent}</p>
          <CatalogForm
            entity="product"
            inlinePiece
            customers={customers}
            existing={availablePieces}
            canSuggest={canSuggest}
            copy={inline.copy}
            available={available}
            onCreated={(piece) => {
              setCreated((items) => [...items, piece]);
              const next = [...components];
              next.splice(
                inline.index + (inline.copy ? 1 : 0),
                inline.copy ? 0 : 1,
                {
                  pieceId: piece.id,
                  quantity: components[inline.index].quantity,
                },
              );
              setComponents(next);
              setInline(undefined);
            }}
          />
          <button
            className="secondary"
            type="button"
            onClick={() => setInline(undefined)}
          >
            {ar.flow.cancel}
          </button>
        </dialog>
      )}
    </>
  );
}
export function StateButton({
  entity,
  id,
  operation,
}: {
  entity: Entity;
  id: string;
  operation: "review" | "archive";
}) {
  const { submit, busy, message } = useMutation();
  return (
    <span>
      <ActionButton
        busy={busy}
        pendingLabel={
          operation === "archive" ? ar.pending.archive : ar.pending.save
        }
        className="secondary"
        onClick={() => {
          if (operation !== "archive" || window.confirm(ar.archiveConfirm))
            void submit({ kind: "state", entity, id, operation });
        }}
      >
        {ar[operation]}
      </ActionButton>
      <InlineFeedback
        busy={busy}
        message={message}
        error={message !== ar.saved}
      />
    </span>
  );
}
