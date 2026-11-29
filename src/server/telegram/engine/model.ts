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
  prompt: z.object({ id: z.number(), text: z.string().nullable() }).nullable(),
  reminded: z.boolean(),
  page: z.int().nonnegative(),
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
  };
}

export type Settings = { ttl: number; quantityThreshold: number };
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
        quantity: z.int().positive().max(2147483647).nullable(),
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
  | { type: "text"; text: string }
  | { type: "button"; data: string }
  | { type: "new" | "cancel" | "tick" }
  | { type: "parsed"; notes: ParsedDraft[]; recent: Candidate[] }
  | { type: "resolutions"; values: Resolution[] }
  | {
      type: "matched";
      questionId: string;
      matches: Candidate[];
      phrase: string;
      exact: boolean;
    }
  | { type: "created"; questionId: string; product: Candidate }
);
export type Action =
  | { type: "reply"; text: string; keyboard?: Keyboard }
  | { type: "render" }
  | { type: "close"; messageId: number; text: string }
  | { type: "parse" }
  | { type: "answer"; text: string }
  | { type: "lookup"; question: Question; text: string }
  | { type: "create"; question: Question }
  | { type: "alias"; productId: string; phrase: string };

export type Transition = { session: Session; actions: Action[] };
