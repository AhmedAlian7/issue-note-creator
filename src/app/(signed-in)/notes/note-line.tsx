"use client";

import { useState } from "react";
import { ar } from "@/lib/i18n";
import { maxQuantity, parseNumericQuantity } from "@/lib/quantity";
import { MatchOptions } from "../voice/match-options";
import type { Line } from "../voice/review-model";
import { RemarkFields } from "./remark-fields";

const t = ar.notes;

export function NoteLine({
  line,
  name,
  english,
  thumbnail,
  index,
  length,
  onChange,
  onEdit,
  onMatch,
  onCreate,
  onMove,
  onRemove,
}: {
  line: Line;
  name?: string;
  english?: boolean;
  thumbnail?: string;
  index: number;
  length: number;
  onChange: (patch: Partial<Line>) => void;
  onEdit: () => void;
  onMatch: (id: string, sourceSetId?: string) => void;
  onCreate: () => void;
  onMove: (direction: number) => void;
  onRemove: () => void;
}) {
  const [failedThumbnail, setFailedThumbnail] = useState<string>();
  const [quantityEntry, setQuantityEntry] = useState<string>();
  return (
    <section
      id={"line-" + line.key}
      tabIndex={-1}
      className={
        line.level ? "line-card review-line " + line.level : "line-card"
      }
    >
      <div className="line-title">
        <h2>
          <bdi className="line-index">{index + 1}.</bdi>
          <bdi>{name ?? line.spokenText}</bdi>
        </h2>
        <button className="secondary" onClick={onEdit}>
          {ar.edit}
        </button>
      </div>
      {english && (
        <div className="product-picture">
          {thumbnail && failedThumbnail !== thumbnail ? (
            // eslint-disable-next-line @next/next/no-img-element -- Already transformed by the Cloudinary thumbnail preset.
            <img
              src={thumbnail}
              onError={() => setFailedThumbnail(thumbnail)}
              alt=""
              loading={index === 0 ? "eager" : "lazy"}
              decoding="async"
              width={100}
              height={70}
            />
          ) : (
            <>
              <span aria-hidden="true">—</span>
              <small>{ar.pictureNote.noPicture}</small>
            </>
          )}
        </div>
      )}
      <MatchOptions line={line} choose={onMatch} create={onCreate} />
      <label className="line-quantity">
        {t.quantity}
        <span className="stepper">
          <button
            aria-label={t.quantity + " +"}
            onClick={() =>
              onChange({
                quantity: Math.min(maxQuantity, line.quantity + 1),
              })
            }
          >
            +
          </button>
          <input
            dir="ltr"
            aria-label={t.quantity}
            aria-invalid={line.quantity <= 0 || undefined}
            value={quantityEntry ?? (line.quantity || "")}
            onBlur={() => setQuantityEntry(undefined)}
            onChange={(e) => {
              const text = e.target.value;
              setQuantityEntry(text);
              onChange({
                quantity: parseNumericQuantity(text) ?? 0,
              });
            }}
          />
          <button
            aria-label={t.quantity + " −"}
            disabled={line.quantity <= 1}
            onClick={() => onChange({ quantity: line.quantity - 1 })}
          >
            −
          </button>
        </span>
      </label>
      {english ? (
        <label>
          {ar.pictureNote.recipient}
          <input
            maxLength={300}
            value={line.recipientName ?? ""}
            onChange={(e) => onChange({ recipientName: e.target.value })}
          />
        </label>
      ) : (
        <RemarkFields
          remarks={line.remarks}
          redRemark={line.redRemark}
          onChange={onChange}
        />
      )}
      <div className="tools">
        <button
          className="secondary"
          disabled={index === 0}
          onClick={() => onMove(-1)}
        >
          {t.up}
        </button>
        <button
          className="secondary"
          disabled={index === length - 1}
          onClick={() => onMove(1)}
        >
          {t.down}
        </button>
        <button className="secondary" onClick={onRemove}>
          {t.remove}
        </button>
      </div>
    </section>
  );
}
