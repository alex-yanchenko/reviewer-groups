import { createAsyncStoragePersister } from "@tanstack/query-async-storage-persister";
import type { Query } from "@tanstack/react-query";
import type { PersistQueryClientProviderProps } from "@tanstack/react-query-persist-client";
import type { StorageArea } from "../groups/storage";

export const REVIEWER_LIST_CACHE_KEY = "reviewerListCache";
export const REVIEWER_LIST = "reviewer-list";

const CACHE_MAX_AGE_MS = 4 * 60 * 60 * 1000;

const isOnThePullRequest = (query: Query): boolean => {
  const [name, pullRequest, search] = query.queryKey;
  return name === REVIEWER_LIST && typeof pullRequest === "string" && search === "";
};

const readWithinMaxAge = (query: Query): boolean =>
  Date.now() - query.state.dataUpdatedAt <= CACHE_MAX_AGE_MS;

const sessionStorageOf = (area: StorageArea) => ({
  getItem: async (key: string): Promise<string | null> => {
    const stored = (await area.get(key))[key];
    return typeof stored === "string" ? stored : null;
  },
  setItem: (key: string, value: string) => area.set({ [key]: value }),
  removeItem: (key: string) => area.remove([key]),
});

export const reviewerListCache = (
  area: StorageArea,
  version: string,
): PersistQueryClientProviderProps["persistOptions"] => ({
  persister: createAsyncStoragePersister({
    key: REVIEWER_LIST_CACHE_KEY,
    storage: sessionStorageOf(area),
    throttleTime: 0,
  }),
  buster: version,
  maxAge: CACHE_MAX_AGE_MS,
  dehydrateOptions: {
    shouldDehydrateQuery: (query) =>
      query.state.status === "success" && isOnThePullRequest(query) && readWithinMaxAge(query),
  },
});
