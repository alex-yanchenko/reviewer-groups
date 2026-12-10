import * as z from "zod/mini";
import { mergeGroupOptions, readGroupOptions, readStoredGroup, splitGroupOptions, type Group } from "./group";

export const GROUP_ORDER_KEY = "groupOrder";
export const GROUP_KEY_PREFIX = "group:";
export const GROUP_OPTIONS_KEY_PREFIX = "groupOptions:";
export const LEGACY_GROUPS_KEY = "groups";
export const REPO_ORDER_KEY_PREFIX = "repoOrder:";

export interface StorageArea {
  get(keys: string | null): Promise<Record<string, unknown>>;
  set(items: Record<string, unknown>): Promise<void>;
  remove(keys: string[]): Promise<void>;
}

export interface StoredGroups {
  groups: Group[];
  unreadable: number;
  unreadableNames: string[];
}

const groupOrderSchema = z.array(z.string());
const legacyGroupsSchema = z.array(z.unknown());

export const changesGroups = (changedKeys: readonly string[]): boolean =>
  changedKeys.some(
    (key) =>
      key === GROUP_ORDER_KEY ||
      key === LEGACY_GROUPS_KEY ||
      key.startsWith(GROUP_KEY_PREFIX) ||
      key.startsWith(GROUP_OPTIONS_KEY_PREFIX),
  );

const groupKey = (id: string) => `${GROUP_KEY_PREFIX}${id}`;
const optionsKey = (id: string) => `${GROUP_OPTIONS_KEY_PREFIX}${id}`;

const storedOrder = (stored: Record<string, unknown>): string[] | undefined => {
  const order = groupOrderSchema.safeParse(stored[GROUP_ORDER_KEY]);
  return order.success ? order.data : undefined;
};

type ReadEntry = { group: Group } | { unreadableName: string };

const nameOfUnreadable = (raw: unknown, fallback: string): string => {
  const named = z.object({ name: z.string().check(z.trim(), z.minLength(1)) }).safeParse(raw);
  return named.success ? named.data.name : fallback;
};

const readOrderedGroup = (stored: Record<string, unknown>, id: string): ReadEntry => {
  const raw = stored[groupKey(id)];
  const group = readStoredGroup(raw);
  return group === undefined
    ? { unreadableName: nameOfUnreadable(raw, id) }
    : { group: { ...group, ...readGroupOptions(stored[optionsKey(id)]) } };
};

const readLegacyGroup = (raw: unknown, index: number): ReadEntry => {
  const group = readStoredGroup(raw);
  return group === undefined ? { unreadableName: nameOfUnreadable(raw, `group ${index + 1}`) } : { group };
};

const storedGroupIds = (stored: Record<string, unknown>): string[] =>
  Object.keys(stored)
    .filter((key) => key.startsWith(GROUP_KEY_PREFIX))
    .map((key) => key.slice(GROUP_KEY_PREFIX.length));

const notListedIn = (listed: readonly string[], ids: readonly string[]): string[] => {
  const known = new Set(listed);
  return ids.filter((id) => !known.has(id));
};

const hasGroupKey = (stored: Record<string, unknown>, id: string): boolean =>
  stored[groupKey(id)] !== undefined;

const keylessOrderIds = (stored: Record<string, unknown>): ReadonlySet<string> =>
  new Set((storedOrder(stored) ?? []).filter((id) => !hasGroupKey(stored, id)));

const readEveryGroup = (stored: Record<string, unknown>): ReadEntry[] => {
  const order = storedOrder(stored);
  const legacy = legacyGroupsSchema.safeParse(stored[LEGACY_GROUPS_KEY]);
  if (order === undefined && legacy.success) return legacy.data.map(readLegacyGroup);
  const listed = (order ?? []).filter((id) => hasGroupKey(stored, id));
  return [...listed, ...notListedIn(listed, storedGroupIds(stored))].map((id) =>
    readOrderedGroup(stored, id),
  );
};

const readGroups = (stored: Record<string, unknown>): StoredGroups => {
  const entries = readEveryGroup(stored);
  const groups = entries.flatMap((entry) => ("group" in entry ? [entry.group] : []));
  const unreadableNames = entries.flatMap((entry) =>
    "unreadableName" in entry ? [entry.unreadableName] : [],
  );
  return { groups, unreadable: unreadableNames.length, unreadableNames };
};

export const loadGroups = async (area: StorageArea): Promise<StoredGroups> =>
  readGroups(await area.get(null));

const NOTHING_KEYLESS: ReadonlySet<string> = new Set();

const orderAfterSave = (
  stored: Record<string, unknown>,
  groups: readonly Group[],
  written: ReadonlySet<string>,
  deleted: ReadonlySet<string>,
  keylessWhenLoaded: ReadonlySet<string>,
): string[] => {
  const inStoredOrder = new Set(storedOrder(stored) ?? []);
  const waitsForItsKey = (id: string) => inStoredOrder.has(id) && !keylessWhenLoaded.has(id);
  const listed = groups
    .map((group) => group.id)
    .filter((id) => written.has(id) || hasGroupKey(stored, id) || waitsForItsKey(id));
  const fromStoredOrder = notListedIn(listed, storedOrder(stored) ?? []).filter(
    (id) => !deleted.has(id) && (hasGroupKey(stored, id) || !keylessWhenLoaded.has(id)),
  );
  const known = [...listed, ...fromStoredOrder];
  const unlisted = notListedIn(known, storedGroupIds(stored)).filter((id) => !deleted.has(id));
  return [...known, ...unlisted];
};

const repoOrdersWithout = (
  stored: Record<string, unknown>,
  deleted: ReadonlySet<string>,
): { kept: Record<string, string[]>; emptied: string[] } => {
  const kept: Record<string, string[]> = {};
  const emptied: string[] = [];
  for (const [key, value] of Object.entries(stored)) {
    const order = groupOrderSchema.safeParse(value);
    if (!key.startsWith(REPO_ORDER_KEY_PREFIX) || !order.success) continue;
    const remaining = order.data.filter((id) => !deleted.has(id));
    if (remaining.length === order.data.length) continue;
    if (remaining.length === 0) emptied.push(key);
    else kept[key] = remaining;
  }
  return { kept, emptied };
};

const groupItems = (group: Group, stored: Record<string, unknown>): [string, unknown][] => {
  const [storedGroup, options] = splitGroupOptions(group);
  const items: [string, unknown][] = [[groupKey(group.id), storedGroup]];
  const mergedOptions = mergeGroupOptions(stored[optionsKey(group.id)], options);
  return Object.keys(mergedOptions).length > 0 ? [...items, [optionsKey(group.id), mergedOptions]] : items;
};

const SYNC_QUOTA_BYTES = 102_400;
const SYNC_QUOTA_BYTES_PER_ITEM = 8_192;
const SYNC_MAX_ITEMS = 512;
const BYTES_PER_KB = 1_024;

export class SyncQuotaError extends Error {
  override readonly name = "SyncQuotaError";
  constructor(bytes: number) {
    super(
      `These groups need ${Math.ceil(bytes / BYTES_PER_KB)} KB of Chrome sync storage, which holds ${SYNC_QUOTA_BYTES / BYTES_PER_KB} KB.`,
    );
  }
}

export class SyncItemCountError extends Error {
  override readonly name = "SyncItemCountError";
  constructor() {
    super(`These groups need more than the ${SYNC_MAX_ITEMS} items Chrome sync storage holds.`);
  }
}

export class SyncItemTooLargeError extends Error {
  override readonly name = "SyncItemTooLargeError";
  constructor(groupName: string) {
    super(`The group "${groupName}" is too large for one Chrome sync item.`);
  }
}

const itemBytes = (key: string, value: unknown): number =>
  new TextEncoder().encode(key + JSON.stringify(value)).length;

export const fitsOneSyncItem = (key: string, value: unknown): boolean =>
  itemBytes(key, value) <= SYNC_QUOTA_BYTES_PER_ITEM;

export const checkSyncTotals = (stored: Record<string, unknown>, items: Record<string, unknown>): void => {
  const afterWrite = { ...stored, ...items };
  if (Object.keys(afterWrite).length > SYNC_MAX_ITEMS) throw new SyncItemCountError();
  const bytes = Object.entries(afterWrite).reduce((total, [key, value]) => total + itemBytes(key, value), 0);
  if (bytes > SYNC_QUOTA_BYTES) throw new SyncQuotaError(bytes);
};

const checkSyncQuota = (stored: Record<string, unknown>, items: Record<string, unknown>, groups: Group[]) => {
  for (const group of groups) {
    for (const [key, value] of groupItems(group, stored)) {
      if (!fitsOneSyncItem(key, value)) throw new SyncItemTooLargeError(group.name);
    }
  }
  checkSyncTotals(stored, items);
};

const keysOfDeletedGroups = (stored: Record<string, unknown>, deleted: ReadonlySet<string>): string[] => {
  const candidates = new Set([...deleted].flatMap((id) => [groupKey(id), optionsKey(id)]));
  return Object.keys(stored).filter((key) => candidates.has(key));
};

const keysLeftOverByTheWrite = (
  stored: Record<string, unknown>,
  items: Record<string, unknown>,
  groups: Group[],
): string[] => {
  const optionsCleared = groups.map((group) => optionsKey(group.id)).filter((key) => !(key in items));
  const candidates = new Set([...optionsCleared, LEGACY_GROUPS_KEY]);
  return Object.keys(stored).filter((key) => candidates.has(key));
};

const nothingStoredAsIs = (): boolean => false;

const writeGroups = async (
  area: StorageArea,
  groups: Group[],
  deletedIds: readonly string[],
  isStoredAsIs: (group: Group) => boolean,
  keylessWhenLoaded: ReadonlySet<string>,
): Promise<ReadonlySet<string>> => {
  const stored = await area.get(null);
  const saving = new Set(groups.map((group) => group.id));
  const deleted = new Set(deletedIds.filter((id) => !saving.has(id)));
  const writing = storedOrder(stored) === undefined ? groups : groups.filter((group) => !isStoredAsIs(group));
  const repoOrders = repoOrdersWithout(stored, deleted);
  const items: Record<string, unknown> = {
    [GROUP_ORDER_KEY]: orderAfterSave(
      stored,
      groups,
      new Set(writing.map((group) => group.id)),
      deleted,
      keylessWhenLoaded,
    ),
    ...Object.fromEntries(writing.flatMap((group) => groupItems(group, stored))),
    ...repoOrders.kept,
  };
  checkSyncQuota(stored, items, writing);
  const ofDeleted = keysOfDeletedGroups(stored, deleted);
  if (ofDeleted.length > 0) await area.remove(ofDeleted);
  await area.set(items);
  const leftOver = [...keysLeftOverByTheWrite(stored, items, writing), ...repoOrders.emptied];
  if (leftOver.length > 0) await area.remove(leftOver);
  const writtenIds = new Set(writing.map((group) => group.id));
  return new Set((storedOrder(items) ?? []).filter((id) => !hasGroupKey(stored, id) && !writtenIds.has(id)));
};

export const saveGroups = async (
  area: StorageArea,
  groups: Group[],
  deletedIds: readonly string[] = [],
  isStoredAsIs: (group: Group) => boolean = nothingStoredAsIs,
  keylessWhenLoaded: ReadonlySet<string> = NOTHING_KEYLESS,
): Promise<void> => {
  await writeGroups(area, groups, deletedIds, isStoredAsIs, keylessWhenLoaded);
};

export const syncedGroupStore = (area: StorageArea) => {
  const storedAsIs = new WeakSet<Group>();
  let keylessWhenLoaded: ReadonlySet<string> = NOTHING_KEYLESS;
  const remember = (groups: readonly Group[]) => {
    for (const group of groups) storedAsIs.add(group);
  };
  return {
    load: async (): Promise<StoredGroups> => {
      const stored = await area.get(null);
      const loaded = readGroups(stored);
      keylessWhenLoaded = keylessOrderIds(stored);
      remember(loaded.groups);
      return loaded;
    },
    save: async (groups: Group[], deletedIds: readonly string[] = []): Promise<void> => {
      keylessWhenLoaded = await writeGroups(
        area,
        groups,
        deletedIds,
        (group) => storedAsIs.has(group),
        keylessWhenLoaded,
      );
      remember(groups);
    },
  };
};
