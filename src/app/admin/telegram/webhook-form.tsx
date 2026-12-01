"use client";

import { useActionState } from "react";
import { SubmitButton } from "@/app/brand/submit-button";
import { ar } from "@/lib/i18n";
import { registerWebhook } from "./actions";

export function WebhookForm() {
  const [registered, action] = useActionState<boolean | null>(
    registerWebhook,
    null,
  );
  const t = ar.telegram;
  return (
    <form action={action}>
      <SubmitButton>{t.registerWebhook}</SubmitButton>
      {registered !== null && (
        <p role="status">
          {registered ? t.webhookRegistered : t.webhookRegistrationFailed}
        </p>
      )}
    </form>
  );
}
