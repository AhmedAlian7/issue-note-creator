import { z } from "zod";
import { parsedDraft, type ParsedDraft } from "@/ai/text";
import type { Keyboard } from "../api";

export const candidate = z.object({ id: z.string(), nameAr: z.string() });
export type Candidate = z.infer<typeof candidate>;
export const question = z.object({
  id: z.string(),
  kind: z.enum([
    "customer",
    "product",
    "name",
    "quantity",
    "unusual",
    "split",
    "items",
  ]),
  note: z.int().nonnegative(),
  line: z.int().nonnegative().nullable(),
  phrase: z.string(),
  choices: candidate.array(),
  search: z.boolean(),
});
export type Question = z.infer<typeof question>;
export const state = z.enum([
  "IDLE",
  "PARSING",
  "NEEDS_INFO",
  "REVIEW",
  "CONFIRMED",
  "CANCELLED",
]);
export const editFields = [
  "quantity",
  "product",
  "add",
  "customer",
  "remarks",
] as const;
const askedQuestion = z.object({
  id: z.string(),
  kind: z.string(),
  phrase: z.string(),
});
const snapshot = z.object({
  note: parsedDraft,
  changed: z.number().array(),
  removed: z.boolean(),
});
export const draftData = z.object({
  notes: parsedDraft.array(),
  parse: z
    .object({
      updateId: z.number(),
      text: z.string(),
      target: z.union([
        z.literal("all"),
        z.literal("append"),
        z.int().nonnegative(),
      ]),
    })
    .nullable(),
  prompt: z
    .object({
      id: z.number(),
      text: z.string().nullable(),
      messageId: z.number().optional(),
    })
    .nullable(),
  reminded: z.boolean(),
  page: z.int().nonnegative(),
  originalMessageId: z.int().nullable().default(null),
  photoId: z.int().nullable().default(null),
  history: snapshot.array().default([]),
  changed: z.number().array().default([]),
  removed: z.boolean().default(false),
  edit: z
    .object({
      field: z.enum(["menu", "line", ...editFields]),
      line: z.int().nonnegative().default(0),
    })
    .nullable()
    .default(null),
  receipt: z.string().nullable().default(null),
  confirmCallback: z.string().nullable().default(null),
  duplicateWarning: z.boolean().default(false),
  duplicateNote: z.int().nullable().default(null),
  recent: candidate.array().max(4).default([]),
  metricId: z.string().nullable().default(null),
  askedQuestions: askedQuestion.array().max(200).default([]),
  issuedDrafts: parsedDraft.array().default([]),
});
export type Session = z.infer<typeof draftData> & {
  state: z.infer<typeof state>;
  questions: Question[];
  draftVersion: number;
  messageId: number | null;
  expiresAt: number;
};

export function initialSession(draftVersion = 0): Session {
  return {
    state: "IDLE",
    notes: [],
    questions: [],
    parse: null,
    prompt: null,
    reminded: false,
    page: 0,
    draftVersion,
    messageId: null,
    expiresAt: 0,
    originalMessageId: null,
    photoId: null,
    history: [],
    changed: [],
    removed: false,
    edit: null,
    receipt: null,
    confirmCallback: null,
    duplicateWarning: false,
    duplicateNote: null,
    recent: [],
    metricId: null,
    askedQuestions: [],
    issuedDrafts: [],
  };
}

export type Settings = {
  ttl: number;
  quantityThreshold: number;
  duplicateWindow: number;
  previewMode: "text" | "numbered" | "image";
};
export const resolutions = z.strictObject({
  resolutions: z
    .array(
      z.strictObject({
        questionId: z.string().max(64),
        action: z.enum([
          "pick",
          "lookup",
          "quantity",
          "new",
          "rename",
          "keep",
          "split",
          "first",
          "items",
        ]),
        choice: z.int().positive().nullable(),
        quantity: z.number().positive().max(2147483647).nullable(),
        text: z.string().trim().max(4096).nullable(),
      }),
    )
    .max(200),
});
export type Resolution = z.infer<typeof resolutions>["resolutions"][number];

export type Event = {
  now: number;
  id: number;
  settings: Settings;
} & (
  | { type: "text"; text: string; messageId?: number; edited?: boolean }
  | { type: "button"; data: string; callbackId?: string; messageId?: number }
  | { type: "new" | "cancel" | "tick" }
  | {
      type: "parsed";
      notes: ParsedDraft[];
      recent: Candidate[];
      fallback?: boolean;
    }
  | { type: "resolutions"; values: Resolution[] }
  | {
      type: "matched";
      questionId: string;
      matches: Candidate[];
      phrase: string;
      exact: boolean;
    }
  | { type: "created"; questionId: string; product: Candidate }
  | {
      type: "reviewed";
      note: ParsedDraft;
      changed: number[];
      removed: boolean;
      quantityChanges: number[];
    }
);
export type Action =
  | { type: "reply"; text: string; keyboard?: Keyboard }
  | { type: "render" }
  | { type: "close"; messageId: number; text: string }
  | { type: "parse" }
  | { type: "answer"; text: string }
  | { type: "reviewEdit"; text: string }
  | { type: "confirm"; callbackId: string }
  | { type: "lookup"; question: Question; text: string }
  | { type: "create"; question: Question }
  | { type: "alias"; productId: string; phrase: string };

export type Transition = { session: Session; actions: Action[] };
