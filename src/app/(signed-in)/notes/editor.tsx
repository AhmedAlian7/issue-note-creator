"use client";
import {
  useEffect,
  useEffectEvent,
  useId,
  useRef,
  useState,
  useTransition,
} from "react";
import Link from "@/app/brand/pending-link";
import { useRouter } from "next/navigation";
import { ActionButton, InlineFeedback } from "@/app/brand/submit-button";
import { CatalogForm } from "@/app/catalog-forms";
import { ar } from "@/lib/i18n";
import { noteInput } from "@/lib/inputs";
import { parseNumericQuantity } from "@/lib/quantity";
import { normalizeArabic } from "@/lib/note-filters";
import { SetHeader } from "./set-header";
import { formatItemText } from "@/lib/item-text";
import { PdfPreview } from "./pdf-preview";
import { useOnline } from "@/app/pwa/connectivity";
import { deleteDraft, putDraft } from "@/app/pwa/drafts";
import { SpeechTools } from "../voice/speech-tools";
import {
  blockers,
  expandReviewLine,
  type Draft,
  type Item,
  type Line,
  type Product,
  productSearchNames,
  switchTemplate,
} from "../voice/review-model";
import { command, CommandError } from "./command";
import { IssueReview } from "./issue-review";
import { NoteLine } from "./note-line";
const t = ar.notes,
  f = ar.flow;

function noteFields(value: Draft) {
  return {
    template: value.template,
    customerId: value.customerId,
    lines: value.lines.map(
      ({
        productId,
        quantity,
        recipientName,
        remarks,
        redRemark,
        sourceSetId,
        setGroupId,
      }) => ({
        ...(sourceSetId ? { sourceSetId, setGroupId } : {}),
        productId,
        quantity,
        recipientName,
        remarks,
        redRemark,
      }),
    ),
  };
}
type Props = {
  customers: Item[];
  products: Product[];
  picturesAvailable?: boolean;
  limits?: { green: number; yellow: number };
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
  picturesAvailable,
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
  const [data, setData] = useState(() =>
      initial.template
        ? initial
        : {
            ...initial,
            template:
              customers.find((c) => c.id === initial.customerId)
                ?.defaultTemplate ?? "ARABIC_STANDARD",
          },
    ),
    [products, setProducts] = useState(catalog);
  const template = data.template ?? "ARABIC_STANDARD";
  const english = template === "ENGLISH_PICTURE";

  const dialog = useRef<HTMLDialogElement>(null);
  const [preview, setPreview] = useState<string>();

  const [savedData, setSavedData] = useState(data);
  const original = useRef(data);
  const [summary, setSummary] = useState(false),
    [working, setBusy] = useState<"draft" | "issue" | "review" | null>(null),
    [message, setMessage] = useState("");
  const [number, setNumber] = useState<number>();
  const [nextNumber, setNextNumber] = useState<number>();
  const [verifyIssue, setVerifyIssue] = useState<string>();
  const [hasDraftUrl, setHasDraftUrl] = useState(false);
  const busy = !!working || navigating;
  const [query, setQuery] = useState(""),
    [adding, setAdding] = useState(false),
    [reason, setReason] = useState("");
  const [pickerOpen, setPickerOpen] = useState(false);
  const [activeOption, setActiveOption] = useState(-1);
  const [replacing, setReplacing] = useState<string | null>(null);
  const [pendingSet, setPendingSet] = useState<{
    id: string;
    quantity: string;
    single: boolean;
  }>();
  const [removed, setRemoved] = useState<{ line: Line; index: number }>();
  const picker = useRef<HTMLInputElement>(null);
  const options = useRef<HTMLDivElement>(null);
  const optionsId = useId();
  const productNameInput = useRef<HTMLDivElement>(null);
  const mounted = useRef(false);
  const heading = useRef<HTMLHeadingElement>(null);
  const customer = useRef<HTMLSelectElement>(null);
  const templateChosen = useRef(!!initial.template);
  const currentId = useRef(noteId),
    timestamp = useRef(updatedAt),
    saved = useRef(noteId && !queueId ? data : null),
    localId = useRef(queueId),
    queue = useRef(Promise.resolve());
  function save(value: Draft, allowDevice = false) {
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
  }
  const autosave = useEffectEvent(() => {
    if (
      online &&
      !busy &&
      saved.current !== data &&
      (voice || data !== original.current)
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
  function chooseTemplate(next: typeof template) {
    templateChosen.current = true;
    setData((d) => switchTemplate(d, next));
  }
  function changeLine(key: string, patch: Partial<Line>) {
    setData((d) => ({
      ...d,
      lines: d.lines.map((l) => (l.key === key ? { ...l, ...patch } : l)),
    }));
  }
  function select(
    productId: string,
    {
      key = replacing,
      quantity,
      source,
      created,
      single,
    }: {
      key?: string | null;
      quantity?: number;
      source?: string;
      created?: Product;
      single?: boolean;
    } = {},
  ) {
    const product = created ?? products.find((item) => item.id === productId);
    const line = key ? data.lines.find((l) => l.key === key) : undefined;
    if (!line && product?.kind === "SET" && quantity === undefined) {
      setPendingSet({
        id: productId,
        quantity: "1",
        single: !!product.singleLineSet,
      });
      closePicker();
      return;
    }
    const parents = products.filter(
      (p) => p.active && p.components?.some((c) => c.piece.id === productId),
    );
    const origin = source ?? (parents.length === 1 ? parents[0].id : undefined);
    const selected: Line = line
      ? {
          ...line,
          productId,
          level: line.level ? ("GREEN" as const) : undefined,
        }
      : {
          key: crypto.randomUUID(),
          productId,
          quantity: quantity ?? 1,
          remarks: t.defaultRemarks,
          redRemark: false,
        };
    {
      selected.sourceSetId = origin;
      selected.setGroupId = origin
        ? origin === line?.sourceSetId
          ? line.setGroupId
          : crypto.randomUUID()
        : null;
      if (!origin && parents.length > 1) {
        selected.level = "YELLOW";
        selected.spokenText = product?.nameAr;
        selected.candidates = parents.map((s) => ({
          id: productId,
          nameAr: formatItemText(s.nameAr, product?.nameAr ?? null, null),
          sourceSetId: s.id,
          score: 1,
        }));
      }
    }
    const expanded = expandReviewLine(
      selected,
      product && single !== undefined
        ? { ...product, singleLineSet: single }
        : product,
      500 - data.lines.length + (line ? 1 : 0),
    );
    if (!expanded) {
      setMessage(ar.productSet.invalid);
      return;
    }
    const fallback = customers.find(
      (c) => c.active && c.id === product?.defaultCustomerId,
    );
    const useTemplate = !templateChosen.current;
    setData((d) => ({
      ...d,
      ...(!d.customerId && fallback
        ? {
            customerId: fallback.id,
            template: useTemplate
              ? (fallback.defaultTemplate ?? d.template)
              : d.template,
          }
        : {}),
      lines: line
        ? d.lines.flatMap((item) => (item.key === key ? expanded : [item]))
        : [...d.lines, ...expanded],
    }));
    if (key) {
      if (
        !created &&
        single === undefined &&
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
    }
    setPendingSet(undefined);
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
  function run(key: NonNullable<typeof working>, fn: () => Promise<void>) {
    if (busy) return;
    setBusy(key);
    setMessage("");
    void fn()
      .catch((e) => setMessage(e instanceof Error ? e.message : t.error))
      .finally(() => setBusy(null));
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
      if (error instanceof CommandError && error.status < 500) {
        if (error.nextNumber !== undefined) setNextNumber(error.nextNumber);
        throw error;
      }
      setVerifyIssue(id);
      setMessage(ar.issueUi.interrupted);
    }
  }
  const search = normalizeArabic(query);
  const showPicker = pickerOpen && !adding;
  const searchProducts = () =>
    products.filter(
      (p) => p.active && productSearchNames(p).some((v) => v.includes(search)),
    );
  const matches = showPicker ? searchProducts() : [];
  const exactMatch = matches.some((p) =>
    productSearchNames(p).includes(search),
  );
  const byId = new Map(products.map((p) => [p.id, p]));
  const name = (productId: string | null, sourceSetId?: string | null) => {
    const product = byId.get(productId ?? "");
    const set = english && sourceSetId ? byId.get(sourceSetId) : undefined;
    if (set && product) return formatItemText(set.nameAr, product.nameAr, null);
    return product?.nameAr;
  };
  const invalidCount = (line: Line) =>
    byId.get(line.productId ?? "")?.kind === "SET" &&
    !Number.isInteger(line.quantity);
  const blocker =
    blockers(data) ||
    (data.lines.some(invalidCount) ? ar.productSet.wholeCount : "");
  const rows = data.lines.map((line, index) => ({ line, index }));
  const needsAttention = (line: Line) =>
    !line.productId ||
    line.level === "YELLOW" ||
    line.level === "RED" ||
    invalidCount(line) ||
    line.quantity <= 0;
  const flagged = rows.filter(({ line }) => needsAttention(line));
  const canSaveDraft =
    !!userId || (online && noteInput.safeParse(noteFields(data)).success);
  const Container = voice ? "section" : "main";
  return (
    <Container className={voice ? "note-desk" : "desk note-desk"}>
      <header>
        <h1 ref={heading} tabIndex={-1}>
          {summary ? t.summary : amend ? t.supersede : t.editor}
        </h1>
        {!amend && canConfirm && (
          <p className="save-status" role="status">
            {message === t.waiting
              ? ar.pending.save
              : message && message !== ar.saved && message !== t.savedOnDevice
                ? message
                : savedData !== data
                  ? online
                    ? ar.pending.unsaved
                    : ar.pending.wait
                  : message}
          </p>
        )}
        {amend && message && <p role="alert">{message}</p>}
        {!online && <p role="status">{ar.pwa.offline}</p>}
      </header>
      <fieldset disabled={busy} className="fields">
        {!summary && (
          <div className="editor-workbench">
            <div className="editor-context">
              <label>
                {t.customer}
                <select
                  ref={customer}
                  value={data.customerId ?? ""}
                  onChange={(e) => {
                    const customerId = e.target.value || null;
                    setData({
                      ...data,
                      customerId,
                      template:
                        !templateChosen.current &&
                        !data.customerId &&
                        !data.lines.length
                          ? (customers.find((c) => c.id === customerId)
                              ?.defaultTemplate ?? template)
                          : template,
                    });
                  }}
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
              <fieldset className="template-choice">
                <legend>{ar.template}</legend>
                {(["ARABIC_STANDARD", "ENGLISH_PICTURE"] as const).map(
                  (key) => (
                    <button
                      type="button"
                      key={key}
                      aria-pressed={template === key}
                      onClick={() => chooseTemplate(key)}
                    >
                      {ar.templates[key]}
                    </button>
                  ),
                )}
                <small>{ar.designHelp}</small>
              </fieldset>
            </div>
            <div className="editor-content">
              {data.lines.length > 0 && (
                <h2 className="ledger-heading">
                  {ar.issueUi.items} · {data.lines.length}
                </h2>
              )}
              {flagged.length > 0 && (
                <button
                  type="button"
                  className="secondary"
                  onClick={() =>
                    document
                      .getElementById("line-" + flagged[0].line.key)
                      ?.focus()
                  }
                >
                  {ar.issueUi.attention} · {flagged.length}
                </button>
              )}
              {rows.map(({ line, index: i }) => (
                <div className="review-entry" key={line.key}>
                  {line.setGroupId &&
                    line.sourceSetId &&
                    byId.has(line.sourceSetId) &&
                    data.lines.find((l) => l.setGroupId === line.setGroupId) ===
                      line && (
                      <SetHeader
                        showRecipient={english}
                        lines={data.lines}
                        group={line.setGroupId}
                        set={byId.get(line.sourceSetId)!}
                        products={byId}
                        update={(lines) => {
                          setRemoved(undefined);
                          setData({ ...data, lines });
                        }}
                      />
                    )}
                  <NoteLine
                    line={line}
                    english={english}
                    thumbnail={byId.get(line.productId ?? "")?.thumbnail}
                    name={name(line.productId, line.sourceSetId)}
                    index={i}
                    length={data.lines.length}
                    onChange={(patch) => changeLine(line.key, patch)}
                    onEdit={() => {
                      setReplacing(line.key);
                      setQuery("");
                      setAdding(false);
                      setActiveOption(-1);
                      setPickerOpen(true);
                      picker.current?.focus();
                    }}
                    onMatch={(id, source) =>
                      select(id, { key: line.key, source })
                    }
                    onCreate={() => {
                      setReplacing(line.key);
                      setQuery(line.spokenText ?? "");
                      setAdding(true);
                      requestAnimationFrame(() =>
                        productNameInput.current
                          ?.querySelector("input")
                          ?.focus(),
                      );
                    }}
                    onMove={(direction) => move(i, direction)}
                    onRemove={() => {
                      setData({
                        ...data,
                        lines: data.lines.filter((l) => l.key !== line.key),
                      });
                      if (replacing === line.key) setReplacing(null);
                      setRemoved({ line, index: i });
                    }}
                  />
                  {line.productId &&
                    byId.get(line.productId)?.kind === "SET" &&
                    !needsAttention(line) && (
                      <button
                        type="button"
                        className="secondary"
                        onClick={() =>
                          select(line.productId!, {
                            key: line.key,
                            single: false,
                          })
                        }
                      >
                        {ar.productSet.split}
                      </button>
                    )}
                </div>
              ))}
              <section className="picker">
                <h2>{replacing ? t.chooseProduct : t.addLine}</h2>
                <div
                  className="product-picker"
                  onBlur={(e) => {
                    if (!e.currentTarget.contains(e.relatedTarget))
                      closePicker();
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
                        setPendingSet(undefined);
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
                        } else if (
                          e.key === "ArrowDown" ||
                          e.key === "ArrowUp"
                        ) {
                          e.preventDefault();
                          setPickerOpen(true);
                          setAdding(false);
                          const candidates = showPicker
                            ? matches
                            : searchProducts();
                          if (!candidates.length) return;
                          const next =
                            e.key === "ArrowDown"
                              ? Math.min(
                                  activeOption + 1,
                                  candidates.length - 1,
                                )
                              : activeOption < 0
                                ? candidates.length - 1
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
                              <bdi>{name(p.id)}</bdi>
                              {p.kind === "SET" && <> · {ar.productSet.name}</>}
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
                            setAdding(true);
                            closePicker();
                            requestAnimationFrame(() =>
                              productNameInput.current
                                ?.querySelector("input")
                                ?.focus(),
                            );
                          }}
                        >
                          {t.addNew}
                        </button>
                      )}
                    </div>
                  )}
                </div>
                {pendingSet && (
                  <div className="fields">
                    <bdi>{name(pendingSet.id)}</bdi>
                    <label>
                      {ar.productSet.layout}
                      <select
                        value={pendingSet.single ? "single" : "separate"}
                        onChange={(e) =>
                          setPendingSet({
                            ...pendingSet,
                            single: e.target.value === "single",
                          })
                        }
                      >
                        <option value="separate">
                          {ar.productSet.separate}
                        </option>
                        <option value="single">{ar.productSet.single}</option>
                      </select>
                    </label>
                    <label>
                      {ar.productSet.count}
                      <input
                        inputMode="numeric"
                        value={pendingSet.quantity}
                        onChange={(e) =>
                          setPendingSet({
                            ...pendingSet,
                            quantity: e.target.value,
                          })
                        }
                      />
                    </label>
                    <button
                      onClick={() =>
                        select(pendingSet.id, {
                          key: null,
                          single: pendingSet.single,
                          quantity:
                            parseNumericQuantity(pendingSet.quantity) ?? 0,
                        })
                      }
                    >
                      {pendingSet.single
                        ? ar.productSet.addSingle
                        : ar.productSet.expand}
                    </button>
                    <button
                      className="secondary"
                      onClick={() => setPendingSet(undefined)}
                    >
                      {f.cancel}
                    </button>
                  </div>
                )}
                {adding && (
                  <div ref={productNameInput}>
                    <CatalogForm
                      entity="product"
                      customers={customers}
                      initialName={query.trim()}
                      available={picturesAvailable}
                      existing={products.map((p) => ({
                        id: p.id,
                        displayName: p.nameAr,
                        aliases: p.aliases,
                      }))}
                      onCreated={(p) => {
                        const created = {
                          id: p.id,
                          defaultCustomerId: p.defaultCustomerId,
                          nameAr: p.displayName,
                          thumbnail: p.thumbnail,
                          active: true,
                          aliases: p.aliases ?? [],
                        };
                        setProducts((prev) => [...prev, created]);
                        select(p.id, { created });
                      }}
                    />
                  </div>
                )}
                {(adding || replacing) && (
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
              {canConfirm && (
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
            </div>
          </div>
        )}
        {summary && (
          <IssueReview
            draft={data}
            customerName={
              customers.find((customer) => customer.id === data.customerId)
                ?.nameAr
            }
            name={name}
            nextNumber={nextNumber}
            number={number}
            setNumber={setNumber}
            online={online}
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
        {online && (
          <button
            type="button"
            className="secondary"
            disabled={!online || !!blocker}
            onClick={() => {
              setPreview(
                JSON.stringify({
                  action: "preview",
                  fields: { ...noteFields(data), template },
                }),
              );
              dialog.current?.showModal();
            }}
          >
            {ar.pictureNote.preview}
          </button>
        )}
        <div className="note-actions">
          {summary ? (
            <>
              <ActionButton
                busy={working === "issue" || navigating}
                pendingLabel={ar.pending.issue}
                disabled={
                  !online ||
                  !!verifyIssue ||
                  (amend && !reason.trim()) ||
                  (number !== undefined &&
                    nextNumber !== undefined &&
                    number <= nextNumber)
                }
                onClick={() => run("issue", issue)}
              >
                {amend ? t.supersede : t.confirm}
              </ActionButton>
              {verifyIssue ? (
                <a className="shortcut-link" href={"/notes/" + verifyIssue}>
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
                  <ActionButton
                    busy={working === "draft"}
                    pendingLabel={ar.pending.draft}
                    className="secondary"
                    disabled={!canSaveDraft}
                    onClick={() => run("draft", () => save(data, true))}
                  >
                    {t.saveDraft}
                  </ActionButton>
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
                <ActionButton
                  busy={working === "review"}
                  pendingLabel={ar.pending.review}
                  disabled={!online || !!blocker}
                  aria-describedby={blocker ? "review-blocker" : undefined}
                  onClick={() =>
                    run("review", async () => {
                      await save(data);
                      if (!amend) {
                        const { nextNumber } = await command({
                          action: "nextNumber",
                        });
                        setNextNumber(nextNumber);
                        if (number !== undefined && number <= nextNumber)
                          setMessage(t.numberAboveCounter(nextNumber));
                      }
                      switchReview(true);
                    })
                  }
                >
                  {t.summary}
                </ActionButton>
              </>
            )
          )}
        </div>
      </fieldset>
      {
        <dialog
          ref={dialog}
          className="draft-preview"
          aria-label={ar.pictureNote.preview}
          onClose={() => setPreview(undefined)}
        >
          <div className="tools">
            <button onClick={() => dialog.current?.close()}>{ar.back}</button>
            <small>{ar.pictureNote.previewHint}</small>
          </div>
          {preview && <PdfPreview preview={preview} filename="preview.pdf" />}
        </dialog>
      }
      <InlineFeedback busy={busy} />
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
