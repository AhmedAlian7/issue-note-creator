"use client";
import { useState } from "react";
import { ActionButton, InlineFeedback } from "@/app/brand/submit-button";
import { ar } from "@/lib/i18n";
import {
  defaultCompany,
  frequencies,
  type Schedule,
} from "@/lib/report-config";
import { save, testReport } from "./actions";
const t = ar.reports;
export function SettingsForm(props: {
  schedule: Schedule;
  confirmation: { enabled: boolean; recipients: string[] };
  company: typeof defaultCompany;
  start: number;
  limits: { green: number; yellow: number };
}) {
  const [status, setStatus] = useState<Record<string, string | null>>({});
  async function run(key: string, task: () => Promise<string>) {
    if (status[key] === null) return;
    setStatus((old) => ({ ...old, [key]: null }));
    let result: string;
    try {
      result = await task();
    } catch {
      result = ar.notes.error;
    }
    setStatus((old) => ({ ...old, [key]: result }));
  }
  function submit(key: string, value: unknown) {
    return run(key, () => save({ key, value }));
  }
  function control(key: string, test?: () => Promise<string>) {
    const busy = status[key] === null;
    const message = status[key] ?? "";
    return (
      <>
        <ActionButton
          type={test ? "button" : "submit"}
          className={test ? "secondary" : undefined}
          busy={busy}
          pendingLabel={test ? ar.pending.email : ar.pending.save}
          onClick={test ? () => run(key, test) : undefined}
        >
          {test ? t.test : ar.save}
        </ActionButton>
        <InlineFeedback
          busy={busy}
          message={message}
          error={!!message && message !== ar.saved && message !== t.tested}
        />
      </>
    );
  }
  return (
    <>
      <form
        className="report-panel fields"
        onSubmit={async (event) => {
          event.preventDefault();
          const form = new FormData(event.currentTarget);
          await submit("confirmationEmail", {
            enabled: form.has("enabled"),
            recipients: String(form.get("recipients"))
              .split(/[,،;\n]/)
              .map((value) => value.trim())
              .filter(Boolean),
          });
        }}
      >
        <h2>{ar.confirmationEmail.settings}</h2>
        <label>
          <input
            type="checkbox"
            name="enabled"
            defaultChecked={props.confirmation.enabled}
          />
          {ar.confirmationEmail.enabled}
        </label>
        <label>
          {t.recipients}
          <input
            name="recipients"
            defaultValue={props.confirmation.recipients.join(", ")}
            maxLength={25_500}
            dir="ltr"
          />
        </label>
        {control("confirmationEmail")}
      </form>
      <form
        className="fields"
        onSubmit={async (event) => {
          event.preventDefault();
          const f = new FormData(event.currentTarget);
          const s = { ...props.schedule, skipEmpty: f.has("skipEmpty") };
          for (const k of frequencies) {
            Object.assign(s, {
              [k]: {
                enabled: f.has(k + ".enabled"),
                time: String(f.get(k + ".time")),
                recipients: String(f.get(k + ".recipients"))
                  .split(/[,،;\n]/)
                  .map((v) => v.trim())
                  .filter(Boolean),
                ...(k === "weekly"
                  ? { weekday: Number(f.get("weekday")) }
                  : k === "monthly"
                    ? { monthday: Number(f.get("monthday")) }
                    : {}),
              },
            });
          }
          await submit("reportSchedule", s);
        }}
      >
        <h2>{t.schedules}</h2>
        {frequencies.map((k) => (
          <fieldset key={k} className="report-panel">
            <legend>{t[k]}</legend>
            <label>
              <input
                type="checkbox"
                name={k + ".enabled"}
                defaultChecked={props.schedule[k].enabled}
              />
              {t.enabled}
            </label>
            <label>
              {t.time}
              <input
                type="time"
                name={k + ".time"}
                defaultValue={props.schedule[k].time}
                required
              />
            </label>
            {k === "weekly" && (
              <label>
                {t.weekday}
                <select
                  name="weekday"
                  defaultValue={props.schedule.weekly.weekday}
                >
                  {t.weekdays.map((d, i) => (
                    <option key={d} value={i}>
                      {d}
                    </option>
                  ))}
                </select>
              </label>
            )}
            {k === "monthly" && (
              <label>
                {t.monthday}
                <input
                  type="number"
                  min="1"
                  max="31"
                  required
                  name="monthday"
                  defaultValue={props.schedule.monthly.monthday}
                />
                <small>{t.missingDay}</small>
              </label>
            )}
            <label>
              {t.recipients}
              <input
                dir="ltr"
                name={k + ".recipients"}
                defaultValue={props.schedule[k].recipients.join(", ")}
              />
            </label>
            {control("test-" + k, () => testReport(k))}
          </fieldset>
        ))}
        <label>
          <input
            type="checkbox"
            name="skipEmpty"
            defaultChecked={props.schedule.skipEmpty}
          />
          {t.skipEmpty}
        </label>
        {control("reportSchedule")}
      </form>
      <form
        className="fields"
        onSubmit={async (event) => {
          event.preventDefault();
          const f = new FormData(event.currentTarget);
          await submit("company", Object.fromEntries(f));
        }}
      >
        <h2>{t.company}</h2>
        <p>{t.warning}</p>
        {(["website", "phone", "city"] as const).map((k) => (
          <label key={k}>
            {k === "phone" ? ar.phone : t[k]}
            <input
              name={k}
              required
              maxLength={k === "phone" ? 32 : 80}
              defaultValue={props.company[k]}
            />
          </label>
        ))}
        {control("company")}
      </form>
      <form
        className="fields"
        onSubmit={async (event) => {
          event.preventDefault();
          const f = new FormData(event.currentTarget);
          await submit("numberingStart", Number(f.get("start")));
        }}
      >
        <label>
          {t.start}
          <input
            type="number"
            required
            name="start"
            min="1"
            max="2147483646"
            defaultValue={props.start}
          />
        </label>
        {control("numberingStart")}
      </form>
      <form
        className="fields"
        onSubmit={async (event) => {
          event.preventDefault();
          const f = new FormData(event.currentTarget);
          await submit("voiceThresholds", {
            green: Number(f.get("green")),
            yellow: Number(f.get("yellow")),
          });
        }}
      >
        {(["green", "yellow"] as const).map((k) => (
          <label key={k}>
            {t[k]}
            <input
              required
              type="number"
              step=".01"
              min=".01"
              max="1"
              name={k}
              defaultValue={props.limits[k]}
            />
          </label>
        ))}
        {control("voiceThresholds")}
      </form>
    </>
  );
}
