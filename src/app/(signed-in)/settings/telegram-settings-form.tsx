"use client";
import { ActionButton } from "@/app/brand/submit-button";

import { useState } from "react";
import { ar } from "@/lib/i18n";
import type { TelegramSettings } from "@/server/telegram/settings";
import { saveTelegram } from "./actions";

const t = ar.telegram;
const numbers = [
  ["draftExpiryMinutes", t.draftExpiry, 1440],
  ["quantityWarningThreshold", t.quantityThreshold, 2147483647],
  ["duplicateWindowMinutes", t.duplicateWindow, 1440],
] as const;

export function TelegramSettingsForm({
  settings,
  showHeading,
}: {
  settings: TelegramSettings;
  showHeading: boolean;
}) {
  const [feedback, setFeedback] = useState("");
  const [busy, setBusy] = useState(false);
  return (
    <form
      className="report-panel fields"
      onSubmit={async (event) => {
        event.preventDefault();
        const form = new FormData(event.currentTarget);
        setBusy(true);
        try {
          setFeedback(
            await saveTelegram({
              enabled: form.has("enabled"),
              draftExpiryMinutes: Number(form.get("draftExpiryMinutes")),
              quantityWarningThreshold: Number(
                form.get("quantityWarningThreshold"),
              ),
              duplicateWindowMinutes: Number(
                form.get("duplicateWindowMinutes"),
              ),
              previewMode: form.get("previewMode"),
              notifyOwnerEmail: form.has("notifyOwnerEmail"),
            }),
          );
        } catch {
          setFeedback(ar.notes.error);
        } finally {
          setBusy(false);
        }
      }}
    >
      {showHeading && <h2>{t.settings}</h2>}
      <label>
        <input
          name="enabled"
          type="checkbox"
          defaultChecked={settings.enabled}
        />
        {t.settingsEnabled}
      </label>
      {numbers.map(([key, label, max]) => (
        <label key={key}>
          {label}
          <input
            name={key}
            type="number"
            required
            min={1}
            max={max}
            defaultValue={settings[key]}
          />
        </label>
      ))}
      <label>
        {t.previewMode}
        <select name="previewMode" defaultValue={settings.previewMode}>
          <option value="text">{t.previewText}</option>
          <option value="numbered">{t.previewNumbered}</option>
          <option value="image">{t.previewImage}</option>
        </select>
      </label>
      <label>
        <input
          name="notifyOwnerEmail"
          type="checkbox"
          defaultChecked={settings.notifyOwnerEmail}
          aria-describedby="telegram-email-hint"
        />
        {t.notifyOwnerEmail}
      </label>
      <small id="telegram-email-hint">{t.notifyOwnerEmailHint}</small>
      <ActionButton busy={busy} pendingLabel={ar.pending.save}>
        {t.saveSettings}
      </ActionButton>
      {feedback && <output role="status">{feedback}</output>}
    </form>
  );
}
