"use client";
import { AliasSuggestions, PictureControls } from "./pictures/controls";
import type { Picture } from "@/lib/images";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { PendingIndicator } from "@/app/brand/pending-indicator";
import { ar } from "@/lib/i18n";
import type { NoteTemplate, Role } from "@/generated/prisma/enums";
export type Entity = "product" | "customer" | "user";
type RecordFields = {
  id: string;
  defaultTemplate?: NoteTemplate;
  pictureFileName?: string | null;
  nameEn?: string | null;
  needsPicture?: boolean;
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
type Piece = { id: string; nameAr: string };
function useMutation() {
  const router = useRouter();
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  async function submit(command: object) {
    setBusy(true);
    setMessage("");
    try {
      const result = await fetch("/api/warehouse", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "catalog", command }),
      });
      if (result.status === 401) {
        router.push("/login");
        return false;
      }
      setMessage(
        result.ok
          ? ar.saved
          : result.status === 403
            ? ar.denied
            : result.status === 400
              ? ar.invalid
              : ((await result.json().catch(() => null))?.error ?? ar.conflict),
      );
      if (result.ok) router.refresh();
      return result.ok;
    } catch {
      setMessage(ar.conflict);
      return false;
    } finally {
      setBusy(false);
    }
  }
  return { submit, busy, message };
}
export function CatalogForm({
  entity,
  row,
  catalog = "ARABIC_STANDARD",
  initialName,
  pieces,
  initialPictures = [],
  available = false,
  requirePin = false,
}: {
  entity: Entity;
  row?: RecordFields;
  catalog?: NoteTemplate;
  initialName?: string;
  pieces?: Piece[];
  initialPictures?: Picture[];
  available?: boolean;
  requirePin?: boolean;
}) {
  const { submit, busy, message } = useMutation();
  const [pictures, setPictures] = useState(initialPictures);
  const english = entity === "product" && catalog === "ENGLISH_PICTURE";
  const [components, setComponents] = useState(
    row?.components?.length ? row.components : [{ pieceId: "", quantity: 1 }],
  );
  return (
    <form
      className="fields"
      onSubmit={async (e) => {
        e.preventDefault();
        const form = e.currentTarget;
        const fields = Object.fromEntries(new FormData(form));
        const data =
          entity === "user"
            ? { ...fields, pin: fields.pin || undefined }
            : {
                ...fields,
                ...(entity === "product" ? { catalog } : {}),
                ...(english
                  ? { needsPicture: fields.needsPicture === "on" }
                  : {}),
                aliases: String(fields.aliases)
                  .split(/[,،\n]/)
                  .map((v) => v.trim())
                  .filter(Boolean),
              };
        if (
          (await submit({
            kind: entity,
            id: row?.id,
            fields: pieces ? { ...data, components } : data,
          })) &&
          !row
        ) {
          form.reset();
          setComponents([{ pieceId: "", quantity: 1 }]);
        }
      }}
    >
      <label>
        {ar.name}
        <input
          name={entity === "user" ? "name" : "nameAr"}
          required
          maxLength={180}
          defaultValue={row?.name ?? row?.nameAr ?? initialName}
        />
      </label>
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
            {english ? ar.spokenNames : ar.aliases}
            <input name="aliases" defaultValue={row?.aliases?.join("، ")} />
          </label>
          {entity === "product" ? (
            <>
              {english && (
                <>
                  <label>
                    {ar.printName}
                    <input
                      dir="ltr"
                      required
                      maxLength={180}
                      name="nameEn"
                      defaultValue={row?.nameEn ?? ""}
                    />
                  </label>
                  <AliasSuggestions />
                  <label>
                    {ar.images.file}
                    <input
                      dir="ltr"
                      name="pictureFileName"
                      defaultValue={row?.pictureFileName ?? ""}
                      maxLength={300}
                    />
                  </label>
                  {row ? (
                    available ? (
                      <PictureControls
                        id={row.id}
                        rows={pictures}
                        change={setPictures}
                      />
                    ) : (
                      <p>{ar.images.disabled}</p>
                    )
                  ) : (
                    <p>{ar.images.saveFirst}</p>
                  )}
                  <label>
                    <input
                      key={pictures.length}
                      disabled={pictures.length > 0}
                      type="checkbox"
                      name="needsPicture"
                      defaultChecked={
                        !pictures.length &&
                        (initialPictures.length > 0 ||
                          row?.needsPicture !== false)
                      }
                    />
                    {ar.needsPicture}
                  </label>
                </>
              )}
              <label>
                {ar.category}
                <input name="category" defaultValue={row?.category ?? ""} />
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
            <div className="tools" key={index}>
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
                  {pieces.map((piece) => (
                    <option key={piece.id} value={piece.id}>
                      {piece.nameAr}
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
      <button disabled={busy}>{ar.save}</button>
      <output>{busy ? <PendingIndicator /> : message}</output>
    </form>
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
      <button
        className="secondary"
        disabled={busy}
        onClick={() => submit({ kind: "state", entity, id, operation })}
      >
        {ar[operation]}
      </button>
      <output>{busy ? <PendingIndicator /> : message}</output>
    </span>
  );
}
