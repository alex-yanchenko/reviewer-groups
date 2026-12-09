import * as z from "zod/mini";
import { memberSchema } from "../groups/group";
import type { StorageArea } from "../groups/storage";
import type { LastRequest } from "../messages";

const ticksSchema = z.object({
  groups: z.array(z.string()),
  people: z.array(memberSchema),
  seeded: z.boolean(),
});

export type Ticks = z.infer<typeof ticksSchema>;

export const NO_TICKS: Ticks = { groups: [], people: [], seeded: false };

const stripMessageSchema = z.object({
  headline: z.string(),
  details: z.string(),
  tone: z.enum(["done", "problem", "running"]),
  removable: z.array(memberSchema),
});

export type StripMessage = z.infer<typeof stripMessageSchema>;

const askPickSchema = z.object({
  groupName: z.string(),
  wanted: z.number(),
  picked: z.array(z.object({ login: memberSchema, openRequests: z.nullable(z.number()) })),
});

const sendingSchema = z.object({
  label: z.string(),
  members: z.array(memberSchema),
  picks: z.array(askPickSchema),
  sentAt: z.number(),
});

export type Sending = z.infer<typeof sendingSchema>;

const keptOutcomeSchema = z.object({
  message: stripMessageSchema,
  askedBefore: z.record(z.string(), z.nullable(z.number())),
  sending: z.nullable(sendingSchema),
});

export type KeptOutcome = z.infer<typeof keptOutcomeSchema>;

export type ReadLastRequest = (pullRequest: string) => Promise<LastRequest | null>;

export interface PullRequestMemory {
  loadTicks(pullRequest: string): Promise<Ticks>;
  saveTicks(pullRequest: string, ticks: Ticks): Promise<void>;
  loadOutcome(pullRequest: string): Promise<KeptOutcome | null>;
  saveOutcome(pullRequest: string, outcome: KeptOutcome | null): Promise<void>;
  readLastRequest: ReadLastRequest;
}

const ticksKey = (pullRequest: string) => `ticks:${pullRequest.toLowerCase()}`;
const outcomeKey = (pullRequest: string) => `outcome:${pullRequest.toLowerCase()}`;

const readItem = async <Value>(area: StorageArea, key: string, schema: z.ZodMiniType<Value>) => {
  const parsed = schema.safeParse((await area.get(key))[key]);
  return parsed.success ? parsed.data : undefined;
};

const noPageToAsk: ReadLastRequest = () => Promise.resolve(null);

export const pullRequestMemory = (
  area: StorageArea,
  readLastRequest: ReadLastRequest = noPageToAsk,
): PullRequestMemory => ({
  loadTicks: async (pullRequest) => (await readItem(area, ticksKey(pullRequest), ticksSchema)) ?? NO_TICKS,
  saveTicks: (pullRequest, ticks) => area.set({ [ticksKey(pullRequest)]: ticks }),
  loadOutcome: async (pullRequest) =>
    (await readItem(area, outcomeKey(pullRequest), keptOutcomeSchema)) ?? null,
  saveOutcome: (pullRequest, outcome) =>
    outcome === null
      ? area.remove([outcomeKey(pullRequest)])
      : area.set({ [outcomeKey(pullRequest)]: outcome }),
  readLastRequest,
});
