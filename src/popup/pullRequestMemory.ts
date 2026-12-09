import * as z from "zod/mini";
import { memberSchema } from "../groups/group";
import type { StorageArea } from "../groups/storage";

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

export interface PullRequestMemory {
  loadTicks(pullRequest: string): Promise<Ticks>;
  saveTicks(pullRequest: string, ticks: Ticks): Promise<void>;
  loadOutcome(pullRequest: string): Promise<StripMessage | null>;
  saveOutcome(pullRequest: string, message: StripMessage | null): Promise<void>;
}

const ticksKey = (pullRequest: string) => `ticks:${pullRequest.toLowerCase()}`;
const outcomeKey = (pullRequest: string) => `outcome:${pullRequest.toLowerCase()}`;

const readItem = async <Value>(area: StorageArea, key: string, schema: z.ZodMiniType<Value>) => {
  const parsed = schema.safeParse((await area.get(key))[key]);
  return parsed.success ? parsed.data : undefined;
};

export const pullRequestMemory = (area: StorageArea): PullRequestMemory => ({
  loadTicks: async (pullRequest) => (await readItem(area, ticksKey(pullRequest), ticksSchema)) ?? NO_TICKS,
  saveTicks: (pullRequest, ticks) => area.set({ [ticksKey(pullRequest)]: ticks }),
  loadOutcome: async (pullRequest) =>
    (await readItem(area, outcomeKey(pullRequest), stripMessageSchema)) ?? null,
  saveOutcome: (pullRequest, message) =>
    message === null
      ? area.remove([outcomeKey(pullRequest)])
      : area.set({ [outcomeKey(pullRequest)]: message }),
});
