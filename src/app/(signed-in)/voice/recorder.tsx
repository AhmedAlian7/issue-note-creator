"use client";
import type { EditContext } from "@/ai/edits";
import type { processEdit } from "@/server/voice";
import { useEffect, useRef, useState } from "react";
import { ActionButton } from "@/app/brand/submit-button";
import { InlineFeedback } from "@/app/brand/submit-button";
import { ar } from "@/lib/i18n";
import type { VoiceResult } from "@/ai/pipeline";
import { enqueue, sendVoice, type Selection } from "@/app/pwa/drafts";
import { useOnline } from "@/app/pwa/connectivity";
import { capture } from "./capture";

const labels = ar.voice;
type Props = {
  selection?: Selection;
  userId?: string;
  localOnly?: boolean;
  onResult: (result: VoiceResult) => void;
  label?: string;
  alternative?: React.ReactNode;
  correction?: {
    current: EditContext;
    apply: (result: Awaited<ReturnType<typeof processEdit>>) => void;
  };
};
export function VoiceRecorder({
  selection,
  onResult,
  label,
  correction,
  userId,
  localOnly,
  alternative,
}: Props) {
  const online = useOnline();
  const [typedRequest, setTypedRequest] = useState(false);
  const [stored, setStored] = useState(false);
  const [state, setState] = useState<
    "idle" | "opening" | "recording" | "paused" | "busy"
  >("idle");
  const [meter, setMeter] = useState({ ms: 0, level: 0 });
  const [text, setText] = useState("");
  const [error, setError] = useState("");
  const [typing, setTyping] = useState(false);
  const active = useRef<Awaited<ReturnType<typeof capture>> | null>(null);
  const mounted = useRef(false);
  const box = useRef<HTMLTextAreaElement>(null);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      active.current?.dispose();
    };
  }, []);
  useEffect(() => {
    if (typing && error) box.current?.focus();
  }, [typing, error]);
  function fail(message: string) {
    if (!mounted.current) return;
    setTyping(true);
    setError(message);
    setState("idle");
  }
  async function submit(input: Blob | string) {
    setTypedRequest(typeof input === "string");
    setState("busy");
    setError("");
    setStored(false);

    async function store() {
      if (!userId) return fail(labels.failed);
      try {
        await enqueue(userId, input, selection);
        if (!mounted.current) return;
        setText("");
        setStored(true);
        setState("idle");
      } catch {
        fail(ar.pwa.storageError);
      }
    }
    if (localOnly || (!navigator.onLine && userId)) return store();

    try {
      const typed = typeof input === "string";
      const form = new FormData();
      if (correction) {
        form.set("current", JSON.stringify(correction.current));
        form.set("input", input);
      }
      const response = correction
        ? await fetch("/api/voice/edit", {
            method: "POST",
            headers: selection?.template
              ? { "X-Note-Template": selection.template }
              : undefined,
            body: form,
            signal: AbortSignal.timeout(115_000),
          })
        : await sendVoice(input, userId, undefined, selection);
      const data = await response.json();
      if (!response.ok) {
        if (
          !typed &&
          response.status === 422 &&
          typeof data.transcript === "string"
        )
          setText(data.transcript);
        fail(data.error ?? labels.failed);
        return;
      }
      if (mounted.current) {
        if (correction) correction.apply(data);
        else {
          if (selection?.customerId)
            data.draft.customer.customerId = selection.customerId;
          onResult(data);
        }
        setText(data.transcript);
        setState("idle");
      }
    } catch {
      if (userId) await store();
      else fail(labels.failed);
    }
  }
  async function start() {
    setState("opening");
    setError("");

    setMeter({ ms: 0, level: 0 });
    try {
      const recording = await capture(
        (ms, level) => setMeter({ ms, level }),
        (blob) => {
          active.current = null;
          setMeter((m) => ({ ...m, level: 0 }));
          void submit(blob);
        },
        () => fail(labels.unavailable),
      );
      if (!mounted.current) {
        recording.dispose();
        return;
      }
      active.current = recording;
      setState("recording");
    } catch (err) {
      fail(
        err instanceof DOMException && err.name === "NotAllowedError"
          ? labels.permission
          : labels.unavailable,
      );
    }
  }
  const recording = state === "recording" || state === "paused";
  const seconds = Math.floor(meter.ms / 1000);
  return (
    <div className={alternative ? "fields capture-panel" : "fields"}>
      <ActionButton
        busy={state === "opening" || (state === "busy" && !typedRequest)}
        pendingLabel={state === "opening" ? labels.waiting : labels.busy}
        className={label ? "voice-small" : "voice-mic"}
        data-recording={recording}
        disabled={!recording && state !== "idle"}
        onClick={() => (recording ? active.current?.stop() : void start())}
      >
        <svg
          aria-hidden="true"
          viewBox="0 0 24 24"
          width="32"
          height="32"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
        >
          {recording ? (
            <rect
              x="4"
              y="4"
              width="16"
              height="16"
              rx="3"
              fill="currentColor"
            />
          ) : (
            <>
              <rect x="9" y="2" width="6" height="13" rx="3" />
              <path d="M5 10v2a7 7 0 0 0 14 0v-2M12 19v3m-4 0h8" />
            </>
          )}
        </svg>
        {recording ? labels.stop : (label ?? labels.start)}
      </ActionButton>
      {recording && (
        <>
          {" "}
          <div>
            {labels.time}{" "}
            <time dir="ltr">
              {Math.floor(seconds / 60)}:{String(seconds % 60).padStart(2, "0")}
            </time>{" "}
            · {labels.limit}
          </div>
          <label>
            {labels.level}
            <meter min={0} max={1} value={meter.level} />
          </label>
        </>
      )}
      {recording && (
        <button
          className="secondary"
          onClick={() => {
            if (state === "paused") {
              active.current?.resume();
              setState("recording");
            } else {
              active.current?.pause();
              setState("paused");
            }
          }}
        >
          {state === "paused" ? labels.resume : labels.pause}
        </button>
      )}
      <div className="capture-alternatives">
        <button
          className="secondary"
          aria-expanded={typing}
          disabled={state !== "idle"}
          onClick={() => setTyping(!typing)}
        >
          {ar.flow.type}
        </button>
        {state === "idle" && alternative}
      </div>
      {typing && (
        <>
          <label>
            {labels.text}
            <textarea
              rows={4}
              maxLength={12000}
              ref={box}
              value={text}
              onChange={(e) => setText(e.target.value)}
            />
          </label>
          <ActionButton
            busy={state === "busy" && typedRequest}
            pendingLabel={localOnly || !online ? ar.pending.draft : labels.busy}
            disabled={state !== "idle" || !text.trim()}
            onClick={() => void submit(text)}
          >
            {(localOnly || !online) && userId ? ar.pwa.save : labels.parse}
          </ActionButton>
        </>
      )}
      <InlineFeedback busy={state === "busy" || state === "opening"} />
      {stored && <p role="status">{ar.pwa.queued}</p>}
      {error && <p role="alert">{error}</p>}
    </div>
  );
}
