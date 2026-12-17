"use client";
import { useFormStatus } from "react-dom";
import { useEffect, useState, type ComponentProps } from "react";
import { ar } from "@/lib/i18n";
import { PendingIndicator } from "./pending-indicator";

type Props = ComponentProps<"button"> & {
  busy?: boolean;
  pendingLabel?: string;
};
export function ActionButton({
  busy = false,
  pendingLabel = ar.pending.action,
  children,
  disabled,
  className = "",
  ...props
}: Props) {
  return (
    <>
      <button
        {...props}
        className={"action-button " + className}
        disabled={disabled || busy}
        aria-busy={busy || undefined}
      >
        <span className="action-label" aria-hidden={busy || undefined}>
          {children}
        </span>
        <span className="action-progress" aria-hidden={!busy}>
          {busy ? (
            <PendingIndicator>{pendingLabel}</PendingIndicator>
          ) : (
            <span className="action-space" data-label={pendingLabel} />
          )}
        </span>
      </button>
      {busy && (
        <span className="sr-only" role="status">
          {pendingLabel}
        </span>
      )}
    </>
  );
}
export function SubmitButton(props: Omit<Props, "busy" | "type">) {
  const { pending } = useFormStatus();
  return <ActionButton {...props} type="submit" busy={pending} />;
}

export function InlineFeedback({
  busy,
  message,
  error = false,
}: {
  busy?: boolean;
  message?: string;
  error?: boolean;
}) {
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    if (!busy) return;
    const id = setTimeout(() => setSlow(true), 8000);
    return () => {
      clearTimeout(id);
      setSlow(false);
    };
  }, [busy]);
  return (
    <span
      className="action-feedback"
      role={!busy && error ? "alert" : "status"}
    >
      {busy ? (slow ? ar.pending.slow : "") : message}
    </span>
  );
}
