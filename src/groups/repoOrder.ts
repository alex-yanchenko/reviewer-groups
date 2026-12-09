import * as z from "zod/mini";
import { checkSyncTotals, fitsOneSyncItem, type StorageArea } from "./storage";

export const REPO_ORDER_KEY_PREFIX = "repoOrder:";

const repoOrderSchema = z.array(z.string());

export const repoOrderKey = (repository: string): string =>
  `${REPO_ORDER_KEY_PREFIX}${repository.toLowerCase()}`;

export class RepoOrderTooLargeError extends Error {
  override readonly name = "RepoOrderTooLargeError";
  constructor(repository: string) {
    super(`The order of the groups for ${repository} is too large for one Chrome sync item.`);
  }
}

export const loadRepoOrder = async (area: StorageArea, repository: string): Promise<string[]> => {
  const key = repoOrderKey(repository);
  const stored = repoOrderSchema.safeParse((await area.get(key))[key]);
  return stored.success ? stored.data : [];
};

export const saveRepoOrder = async (area: StorageArea, repository: string, ids: string[]): Promise<void> => {
  const key = repoOrderKey(repository);
  if (ids.length === 0) {
    await area.remove([key]);
    return;
  }
  if (!fitsOneSyncItem(key, ids)) throw new RepoOrderTooLargeError(repository);
  const items = { [key]: ids };
  checkSyncTotals(await area.get(null), items);
  await area.set(items);
};

export const orderLinkedGroups = <Linked extends { id: string }>(
  linked: readonly Linked[],
  storedIds: readonly string[],
): Linked[] => {
  const byId = new Map(linked.map((group) => [group.id, group]));
  const placed = [...new Set(storedIds)].flatMap((id) => {
    const group = byId.get(id);
    return group === undefined ? [] : [group];
  });
  const placedIds = new Set(placed.map((group) => group.id));
  return [...placed, ...linked.filter((group) => !placedIds.has(group.id))];
};
