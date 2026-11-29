"use client";
import { useActionState } from "react";
import { ar } from "@/lib/i18n";
import { SubmitButton } from "@/app/brand/submit-button";
import { generate } from "./actions";
export function GenerateForm({
  users,
}: {
  users: { id: string; name: string }[];
}) {
  const [link, action] = useActionState(generate, null);
  const t = ar.telegram;
  return (
    <form action={action} className="fields">
      <label>
        {t.choose}
        <select name="userId" required defaultValue="">
          <option value="" disabled>
            {t.choose}
          </option>
          {users.map((u) => (
            <option value={u.id} key={u.id}>
              {u.name}
            </option>
          ))}
        </select>
      </label>
      <SubmitButton>{t.generate}</SubmitButton>
      <output aria-live="polite">
        {link ? (
          <>
            {t.issued}{" "}
            <a
              dir="ltr"
              style={{ overflowWrap: "anywhere" }}
              referrerPolicy="no-referrer"
              href={link}
            >
              {link}
            </a>
          </>
        ) : link === "" ? (
          t.missingConfig
        ) : null}
      </output>
    </form>
  );
}
