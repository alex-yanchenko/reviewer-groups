import * as z from "zod/mini";
import { repoPatternSchema } from "../groups/repoPatterns";
import type { StoredItem } from "./storedItems";

export const MOST_RECENT_KEPT = 20;

const recentSchema = z.array(z.unknown());

const readableRepositories = (kept: unknown[]): string[] =>
  kept.flatMap((entry) => {
    const parsed = repoPatternSchema.safeParse(entry);
    return parsed.success ? [parsed.data] : [];
  });

export interface RecentRepositoriesStore {
  load(): Promise<string[]>;
  record(repository: string): Promise<string[]>;
}

export const loadRecentRepositories = async (item: StoredItem): Promise<string[]> => {
  const stored = recentSchema.safeParse(await item.getValue());
  return stored.success ? readableRepositories(stored.data) : [];
};

export const recordRepository = async (item: StoredItem, repository: string): Promise<string[]> => {
  const others = (await loadRecentRepositories(item)).filter(
    (kept) => kept.toLowerCase() !== repository.toLowerCase(),
  );
  const next = [repository, ...others].slice(0, MOST_RECENT_KEPT);
  await item.setValue(next);
  return next;
};
