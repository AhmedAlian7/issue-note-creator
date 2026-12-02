"use client";
import {
  useCallback,
  useEffect,
  useEffectEvent,
  useId,
  useRef,
  useState,
  useTransition,
} from "react";
import Link from "@/app/brand/pending-link";
import { useRouter } from "next/navigation";
import { PendingIndicator } from "@/app/brand/pending-indicator";
import { ar } from "@/lib/i18n";
import { noteInput } from "@/lib/inputs";
import { normalizeArabic } from "@/lib/note-filters";
import { maxQuantity, parseNumericQuantity } from "@/lib/quantity";
import { useOnline } from "@/app/pwa/connectivity";
import { deleteDraft, putDraft } from "@/app/pwa/drafts";
import { SpeechTools } from "../voice/speech-tools";
import {
  blockers,
  type Draft,
  type Item,
  type Line,
} from "../voice/review-model";
import { MatchOptions } from "../voice/match-options";
import { command, CommandError } from "./command";
import { IssueReview } from "./issue-review";
import { RemarkFields } from "./remark-fields";
const t = ar.notes,
  f = ar.flow;
type Product = Item & { aliases: string[] };
function noteFields(value: Draft) {
  return {
    customerId: value.customerId,
    lines: value.lines.map(({ productId, quantity, remarks, redRemark }) => ({
      productId,
      quantity,
      remarks,
      redRemark,
    })),
  };
}
type Props = {
  customers: Item[];
  products: Product[];
  initial: Draft;
  noteId?: string;
  updatedAt?: string;
  amend?: boolean;
  voice?: boolean;
  canConfirm?: boolean;
  userId?: string;
  queueId?: string;
  onBack?: () => void;
};
export function Editor({
  customers,
  products: catalog,
  initial,
  noteId,
  updatedAt,
  amend,
  voice,
  canConfirm = true,
  userId,
  queueId,
  onBack,
}: Props) {
  const router = useRouter();
  const online = useOnline();
  const [navigating, startNavigation] = useTransition();
  const [data, setData] = useState(initial),
    [products, setProducts] = useState(catalog);
  const [savedData, setSavedData] = useState(initial);
  const [summary, setSummary] = useState(false),
    [working, setBusy] = useState(false),
    [message, setMessage] = useState("");
  const [number, setNumber] = useState<number>();
  const [verifyIssue, setVerifyIssue] = useState(false);
  const [quantityEntry, setQuantityEntry] = useState<{
    key: string;
    text: string;
  }>();
  const [hasDraftUrl, setHasDraftUrl] = useState(false);
  const busy = working || navigating;
  const [query, setQuery] = useState(""),
    [adding, setAdding] = useState(false),
    [newName, setNewName] = useState(""),
    [reason, setReason] = useState("");
  const [pickerOpen, setPickerOpen] = useState(false);
  const [activeOption, setActiveOption] = useState(-1);
  const [replacing, setReplacing] = useState<string | null>(null);
  const [removed, setRemoved] = useState<{ line: Line; index: number }>();
  const picker = useRef<HTMLInputElement>(null);
  const options = useRef<HTMLDivElement>(null);
  const optionsId = useId();
  const productNameInput = useRef<HTMLInputElement>(null);
  const mounted = useRef(false);
  const heading = useRef<HTMLHeadingElement>(null);
  const customer = useRef<HTMLSelectElement>(null);
  const currentId = useRef(noteId),
    timestamp = useRef(updatedAt),
    saved = useRef(noteId && !queueId ? initial : null),
    localId = useRef(queueId),
    queue = useRef(Promise.resolve());
  const save = useCallback(
    (value: Draft, allowDevice = false) => {
      const task = queue.current.then(async () => {
        if (amend || !canConfirm) return;
        if (saved.current === value) {
          setMessage(ar.saved);
          return;
        }
        const fields = noteFields(value);
        const canSaveToServer =
          navigator.onLine &&
          !value.lines.some((l) => l.level === "YELLOW" || l.level === "RED") &&
          noteInput.safeParse(fields).success;
        if (!canSaveToServer) {
          if (!allowDevice || !userId) return;
          const id = (localId.current ??= crypto.randomUUID());
          await putDraft({
            id,
            userId,
            createdAt: Date.now(),
            editor: {
              data: value,
              noteId: currentId.current,
              updatedAt: timestamp.current,
            },
          });
          setSavedData(value);
          setMessage(t.savedOnDevice);
          return;
        }
        setMessage(t.waiting);
        const result = await command({
          action: currentId.current ? "edit" : "create",
          id: currentId.current,
          expected: timestamp.current,
          fields,
        });
        currentId.current = result.id;
        if (
          mounted.current &&
          window.location.pathname !== "/notes/" + result.id
        ) {
          window.history.replaceState(null, "", "/notes/" + result.id);
          setHasDraftUrl(true);
        }
        saved.current = value;
        setSavedData(value);
        timestamp.current = result.updatedAt;
        if (localId.current) {
          await deleteDraft(localId.current);
          localId.current = undefined;
        }
        setMessage(ar.saved);
      });
      queue.current = task.catch(() => {
        setMessage(t.error);
      });
      return task;
    },
    [amend, canConfirm, userId],
  );
  const autosave = useEffectEvent(() => {
    if (
      online &&
      !busy &&
      saved.current !== data &&
      (voice || data !== initial)
    )
      void save(data).catch(() => {});
  });
  useEffect(() => {
    mounted.current = true;
    const timer = setInterval(autosave, 2500);
    return () => {
      mounted.current = false;
      clearInterval(timer);
    };
  }, []);
  useEffect(() => {
    if (!removed) return;
    const timer = setTimeout(() => setRemoved(undefined), 5000);
    return () => clearTimeout(timer);
  }, [removed]);
  function changeLine(key: string, patch: Partial<Line>) {
    setData((d) => ({
      ...d,
      lines: d.lines.map((l) => (l.key === key ? { ...l, ...patch } : l)),
    }));
  }
  function select(productId: string, key = replacing, learn = true) {
    if (key) {
      const line = data.lines.find((l) => l.key === key);
      changeLine(key, { productId, level: line?.level ? "GREEN" : undefined });
      if (
        learn &&
        line?.spokenText &&
        (line.level !== "GREEN" || line.productId !== productId)
      )
        void fetch("/api/products/" + productId + "/aliases", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ alias: line.spokenText }),
        })
          .then((res) => {
            if (!res.ok) setMessage(f.aliasFailed);
          })
          .catch(() => setMessage(f.aliasFailed));
    } else
      setData((d) => ({
        ...d,
        lines: [
          ...d.lines,
          {
            key: crypto.randomUUID(),
            productId,
            quantity: 1,
            remarks: t.defaultRemarks,
            redRemark: false,
          },
        ],
      }));
    setReplacing(null);
    setQuery("");
    setAdding(false);
    closePicker();
  }
  function closePicker() {
    setPickerOpen(false);
    setActiveOption(-1);
  }
  function move(index: number, direction: number) {
    const rows = [...data.lines];
    [rows[index], rows[index + direction]] = [
      rows[index + direction],
      rows[index],
    ];
    setData({ ...data, lines: rows });
  }
  function run(fn: () => Promise<void>) {
    setBusy(true);
    setMessage("");
    void fn()
      .catch((e) => setMessage(e instanceof Error ? e.message : t.error))
      .finally(() => setBusy(false));
  }
  function switchReview(next: boolean) {
    setSummary(next);
    requestAnimationFrame(() => heading.current?.focus());
  }
  async function issue() {
    await save(data);
    const id = currentId.current;
    if (!id || !navigator.onLine) throw Error(t.error);
    try {
      const result = await command(
        amend
          ? { action: "supersede", id, fields: noteFields(data), reason }
          : { action: "confirm", id, expected: timestamp.current, number },
      );
      startNavigation(() => {
        router.replace("/notes/" + result.id);
        router.refresh();
      });
    } catch (error) {
      if (error instanceof CommandError && error.status < 500) throw error;
      setVerifyIssue(true);
      setMessage(ar.issueUi.interrupted);
    }
  }
  const search = normalizeArabic(query);
  const matches = products.filter(
    (p) =>
      p.active &&
      [p.nameAr, ...p.aliases].some((v) => normalizeArabic(v).includes(search)),
  );
  const exactMatch = matches.some((p) =>
    [p.nameAr, ...p.aliases].some((v) => normalizeArabic(v) === search),
  );
  const showPicker = pickerOpen && !adding;
  const name = (productId: string | null) =>
    products.find((p) => p.id === productId)?.nameAr;
  const blocker = blockers(data);
  const rows = data.lines.map((line, index) => ({ line, index }));
  const needsAttention = (line: Line) =>
    !line.productId ||
    line.level === "YELLOW" ||
    line.level === "RED" ||
    line.quantity <= 0;
  const flagged = rows.filter(({ line }) => needsAttention(line));
  const verified = rows.filter(({ line }) => !needsAttention(line));
  const canSaveDraft =
    !!userId || (online && noteInput.safeParse(noteFields(data)).success);
  const Container = voice ? "section" : "main";
  return (
    <Container className={voice ? "note-desk" : "desk note-desk"}>
      <header>
        <h1 ref={heading} tabIndex={-1}>
          {summary ? t.summary : amend ? t.supersede : t.editor}
        </h1>
        {!online && <p role="status">{ar.pwa.offline}</p>}
      </header>
      <fieldset disabled={busy} className="fields">
        {!summary && (
          <>
            <label>
              {t.customer}
              <select
                ref={customer}
                value={data.customerId ?? ""}
                onChange={(e) =>
                  setData({ ...data, customerId: e.target.value || null })
                }
              >
                <option value="">{t.choose}</option>
                {customers
                  .filter((c) => c.active || c.id === data.customerId)
                  .map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.nameAr}
                    </option>
                  ))}
              </select>
            </label>
            {[...flagged, ...verified].map(({ line, index: i }, position) => (
              <div className="review-entry" key={line.key}>
                {(position === 0 || position === flagged.length) && (
                  <h2 className="ledger-heading">
                    {position < flagged.length
                      ? ar.issueUi.attention
                      : ar.issueUi.items}
                    <bdi className="ledger-count">
                      {position < flagged.length
                        ? flagged.length
                        : verified.length}
                    </bdi>
                  </h2>
                )}
                <section
                  id={"line-" + line.key}
                  tabIndex={-1}
                  className={
                    line.level
                      ? "line-card review-line " + line.level
                      : "line-card"
                  }
                >
                  <div className="line-title">
                    <h2>
                      <bdi className="line-index">{i + 1}</bdi>
                      <bdi>{name(line.productId) ?? line.spokenText}</bdi>
                    </h2>
                    <button
                      className="secondary"
                      onClick={() => {
                        setReplacing(line.key);
                        setQuery("");
                        setAdding(false);
                        setActiveOption(-1);
                        setPickerOpen(true);
                        picker.current?.focus();
                      }}
                    >
                      {ar.edit}
                    </button>
                  </div>
                  <MatchOptions
                    line={line}
                    choose={(id) => select(id, line.key)}
                    create={() => {
                      setReplacing(line.key);
                      setQuery(line.spokenText ?? "");
                      setNewName(line.spokenText ?? "");
                      setAdding(true);
                      requestAnimationFrame(() =>
                        productNameInput.current?.focus(),
                      );
                    }}
                  />
                  <label className="line-quantity">
                    {t.quantity}
                    <span className="stepper">
                      <button
                        aria-label={t.quantity + " +"}
                        onClick={() =>
                          changeLine(line.key, {
                            quantity: Math.min(maxQuantity, line.quantity + 1),
                          })
                        }
                      >
                        +
                      </button>
                      <input
                        dir="ltr"
                        aria-label={t.quantity}
                        value={
                          quantityEntry?.key === line.key
                            ? quantityEntry.text
                            : line.quantity || ""
                        }
                        onBlur={() => setQuantityEntry(undefined)}
                        onChange={(e) => {
                          const text = e.target.value;
                          setQuantityEntry({ key: line.key, text });
                          changeLine(line.key, {
                            quantity: parseNumericQuantity(text) ?? 0,
                          });
                        }}
                      />
                      <button
                        aria-label={t.quantity + " −"}
                        disabled={line.quantity <= 1}
                        onClick={() =>
                          changeLine(line.key, { quantity: line.quantity - 1 })
                        }
                      >
                        −
                      </button>
                    </span>
                  </label>
                  <RemarkFields
                    remarks={line.remarks}
                    redRemark={line.redRemark}
                    onChange={(patch) => changeLine(line.key, patch)}
                  />
                  <div className="tools">
                    <button
                      className="secondary"
                      disabled={!i}
                      onClick={() => move(i, -1)}
                    >
                      {t.up}
                    </button>
                    <button
                      className="secondary"
                      disabled={i === data.lines.length - 1}
                      onClick={() => move(i, 1)}
                    >
                      {t.down}
                    </button>
                    <button
                      className="secondary"
                      onClick={() => {
                        setData({
                          ...data,
                          lines: data.lines.filter((l) => l.key !== line.key),
                        });
                        if (replacing === line.key) setReplacing(null);
                        setRemoved({ line, index: i });
                      }}
                    >
                      {t.remove}
                    </button>
                  </div>
                </section>
              </div>
            ))}
            <section className="picker">
              <h2>{replacing ? t.chooseProduct : t.addLine}</h2>
              <div
                className="product-picker"
                onBlur={(e) => {
                  if (!e.currentTarget.contains(e.relatedTarget)) closePicker();
                }}
              >
                <label>
                  {t.product}
                  <input
                    ref={picker}
                    role="combobox"
                    autoComplete="off"
                    aria-autocomplete="list"
                    aria-expanded={showPicker}
                    aria-controls={showPicker ? optionsId : undefined}
                    aria-activedescendant={
                      showPicker && matches[activeOption]
                        ? optionsId + "-" + activeOption
                        : undefined
                    }
                    value={query}
                    onFocus={() => setPickerOpen(true)}
                    onClick={() => setPickerOpen(true)}
                    onChange={(e) => {
                      setQuery(e.target.value);
                      setAdding(false);
                      setActiveOption(-1);
                      setPickerOpen(true);
                    }}
                    onKeyDown={(e) => {
                      if (e.nativeEvent.isComposing) return;
                      if (e.key === "Escape" && showPicker) {
                        e.preventDefault();
                        closePicker();
                      } else if (
                        e.key === "Enter" &&
                        showPicker &&
                        matches[activeOption]
                      ) {
                        e.preventDefault();
                        select(matches[activeOption].id);
                      } else if (e.key === "ArrowDown" || e.key === "ArrowUp") {
                        e.preventDefault();
                        setPickerOpen(true);
                        setAdding(false);
                        if (!matches.length) return;
                        const next =
                          e.key === "ArrowDown"
                            ? Math.min(activeOption + 1, matches.length - 1)
                            : activeOption < 0
                              ? matches.length - 1
                              : Math.max(0, activeOption - 1);
                        setActiveOption(next);
                        requestAnimationFrame(() =>
                          options.current?.children[next]?.scrollIntoView({
                            block: "nearest",
                          }),
                        );
                      }
                    }}
                  />
                </label>
                {showPicker && (
                  <div className="product-picker-dropdown">
                    <div
                      ref={options}
                      id={optionsId}
                      role="listbox"
                      aria-label={t.product}
                    >
                      {matches.length ? (
                        matches.map((p, index) => (
                          <button
                            type="button"
                            role="option"
                            tabIndex={-1}
                            aria-selected={index === activeOption}
                            id={optionsId + "-" + index}
                            key={p.id}
                            onMouseDown={(e) => e.preventDefault()}
                            onClick={() => select(p.id)}
                          >
                            {p.nameAr}
                          </button>
                        ))
                      ) : (
                        <div
                          role="option"
                          aria-disabled="true"
                          aria-selected="false"
                        >
                          {t.noProducts}
                        </div>
                      )}
                    </div>
                    {search && !exactMatch && (
                      <button
                        onClick={() => {
                          setNewName(query.trim());
                          setAdding(true);
                          closePicker();
                          requestAnimationFrame(() =>
                            productNameInput.current?.focus(),
                          );
                        }}
                      >
                        {t.addNew}
                      </button>
                    )}
                  </div>
                )}
              </div>
              {adding && (
                <div className="fields">
                  <label>
                    {ar.name}
                    <input
                      ref={productNameInput}
                      maxLength={180}
                      value={newName}
                      onChange={(e) => setNewName(e.target.value)}
                    />
                  </label>
                  <button
                    disabled={!online || !newName.trim()}
                    onClick={() =>
                      run(async () => {
                        const nameAr = newName.trim();
                        const { id } = await command({
                          action: "catalog",
                          command: {
                            kind: "product",
                            fields: { nameAr, aliases: [] },
                          },
                        });
                        setProducts((p) => [
                          ...p,
                          { id, nameAr, active: true, aliases: [] },
                        ]);
                        select(id, replacing, false);
                      })
                    }
                  >
                    {ar.save}
                  </button>
                </div>
              )}
              {replacing && (
                <button
                  className="secondary"
                  onClick={() => {
                    setReplacing(null);
                    setQuery("");
                    setAdding(false);
                    closePicker();
                  }}
                >
                  {f.cancel}
                </button>
              )}
            </section>
            {voice && (
              <SpeechTools
                draft={data}
                update={(next) => {
                  setData(next);
                  setRemoved(undefined);
                  setReplacing(null);
                  setQuery("");
                  setAdding(false);
                  closePicker();
                }}
                products={products}
                customers={customers}
                online={online}
              />
            )}
            {removed && (
              <button
                className="secondary"
                onClick={() => {
                  const lines = [...data.lines];
                  lines.splice(removed.index, 0, removed.line);
                  setData({ ...data, lines });
                  setRemoved(undefined);
                }}
              >
                {f.undo} ·{" "}
                {name(removed.line.productId) ?? removed.line.spokenText}
              </button>
            )}
          </>
        )}
        {summary && (
          <IssueReview
            draft={data}
            customerName={
              customers.find((customer) => customer.id === data.customerId)
                ?.nameAr
            }
            name={name}
            amend={amend}
            number={number}
            setNumber={setNumber}
          />
        )}
        {summary && amend && (
          <label>
            {t.reason}
            <input
              maxLength={1000}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
            />
          </label>
        )}
        <div className="note-actions">
          {summary ? (
            <>
              <button
                disabled={!online || verifyIssue || (amend && !reason.trim())}
                onClick={() => run(issue)}
              >
                {amend ? t.supersede : t.confirm}
              </button>
              {verifyIssue ? (
                <a
                  className="shortcut-link"
                  href={"/notes/" + currentId.current}
                >
                  {ar.issueUi.checkStatus}
                </a>
              ) : (
                <button
                  className="secondary"
                  onClick={() => switchReview(false)}
                >
                  {ar.edit}
                </button>
              )}
            </>
          ) : (
            (canConfirm || amend) && (
              <>
                {!amend && (
                  <button
                    className="secondary"
                    disabled={!canSaveDraft}
                    onClick={() => run(() => save(data, true))}
                  >
                    {t.saveDraft}
                  </button>
                )}
                {blocker && (
                  <div className="review-blocker" id="review-blocker">
                    <p>{blocker}</p>
                    <button
                      className="secondary"
                      onClick={() => {
                        if (!data.customerId) customer.current?.focus();
                        else if (flagged[0])
                          document
                            .getElementById("line-" + flagged[0].line.key)
                            ?.focus();
                        else picker.current?.focus();
                      }}
                    >
                      {ar.issueUi.jump}
                    </button>
                  </div>
                )}
                <button
                  disabled={!online || !!blocker}
                  aria-describedby={blocker ? "review-blocker" : undefined}
                  onClick={() =>
                    run(async () => {
                      await save(data);
                      switchReview(true);
                    })
                  }
                >
                  {t.summary}
                </button>
              </>
            )
          )}
        </div>
      </fieldset>
      <p role="status" className={busy ? "navigation-progress" : undefined}>
        {busy || message === t.waiting ? (
          <PendingIndicator>{t.waiting}</PendingIndicator>
        ) : (message === ar.saved || message === t.savedOnDevice) &&
          savedData !== data ? (
          ""
        ) : (
          message
        )}
      </p>
      {onBack && !hasDraftUrl ? (
        <button className="secondary" disabled={busy} onClick={onBack}>
          {ar.back}
        </button>
      ) : (
        <Link href="/workspace">{ar.back}</Link>
      )}
    </Container>
  );
}
