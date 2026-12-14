import { createAsyncStoragePersister } from "@tanstack/query-async-storage-persister";
import type { Query } from "@tanstack/react-query";
import type {
  PersistedClient,
  Persister,
  PersistQueryClientProviderProps,
} from "@tanstack/react-query-persist-client";
import type { StorageArea } from "../groups/storage";

export const REVIEWER_LIST_CACHE_KEY = "reviewerListCache";
export const REVIEWER_LIST = "reviewer-list";
export const MOST_PULL_REQUESTS_KEPT = 20;

const CACHE_MAX_AGE_MS = 4 * 60 * 60 * 1000;

const readLessThanMaxAgeAgo = (dataUpdatedAt: number): boolean =>
  Date.now() - dataUpdatedAt <= CACHE_MAX_AGE_MS;

export const keptForStorage = (client: PersistedClient): PersistedClient => ({
  ...client,
  clientState: {
    ...client.clientState,
    queries: client.clientState.queries
      .filter((query) => readLessThanMaxAgeAgo(query.state.dataUpdatedAt))
      .sort((newer, older) => older.state.dataUpdatedAt - newer.state.dataUpdatedAt)
      .slice(0, MOST_PULL_REQUESTS_KEPT),
  },
});

const restoringOnlyWhatIsKept = (persister: Persister): Persister => ({
  ...persister,
  restoreClient: async () => {
    const restored = await persister.restoreClient();
    return restored === undefined ? undefined : keptForStorage(restored);
  },
});

const isOnThePullRequest = (query: Query): boolean => {
  const [name, pullRequest, search] = query.queryKey;
  return name === REVIEWER_LIST && typeof pullRequest === "string" && search === "";
};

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
  persister: restoringOnlyWhatIsKept(
    createAsyncStoragePersister({
      key: REVIEWER_LIST_CACHE_KEY,
      storage: sessionStorageOf(area),
      throttleTime: 0,
      serialize: (client) => JSON.stringify(keptForStorage(client)),
    }),
  ),
  buster: version,
  maxAge: CACHE_MAX_AGE_MS,
  dehydrateOptions: {
    shouldDehydrateQuery: (query) =>
      query.state.status === "success" &&
      isOnThePullRequest(query) &&
      readLessThanMaxAgeAgo(query.state.dataUpdatedAt),
  },
});
