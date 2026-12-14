import { loadRepoOrder, saveRepoOrder } from "../../groups/repoOrder";
import {
  changesGroups,
  REPO_ORDER_KEY_PREFIX,
  syncedGroupStore,
  type StorageArea,
} from "../../groups/storage";
import type { DirectoryStore, DraftStore, WatchedGroupStore } from "../../popup/App";
import { loadDirectory, saveDirectory } from "../../popup/directory";
import { loadDraft, saveDraft } from "../../popup/draft";
import { loadLastTab, saveLastTab, type TabStore } from "../../popup/lastTab";
import {
  loadRecentRepositories,
  recordRepository,
  type RecentRepositoriesStore,
} from "../../popup/recentRepositories";
import { directoryItem, draftItem, lastTabItem, recentRepositoriesItem } from "../../popup/storedItems";
import type { RepoOrderStore } from "../../popup/useRepoOrder";

export const syncArea: StorageArea = chrome.storage.sync;
export const sessionArea: StorageArea = chrome.storage.session;

const watchSync = (isRelevant: (changedKeys: string[]) => boolean) => (onChange: () => void) => {
  const listener = (changes: Record<string, chrome.storage.StorageChange>) => {
    if (isRelevant(Object.keys(changes))) onChange();
  };
  chrome.storage.sync.onChanged.addListener(listener);
  return () => chrome.storage.sync.onChanged.removeListener(listener);
};

export const groupStore: WatchedGroupStore = {
  ...syncedGroupStore(syncArea),
  watch: watchSync(changesGroups),
};

export const repoOrderStore: RepoOrderStore = {
  load: (repository) => loadRepoOrder(syncArea, repository),
  save: (repository, ids) => saveRepoOrder(syncArea, repository, ids),
  watch: watchSync((keys) => keys.some((key) => key.startsWith(REPO_ORDER_KEY_PREFIX))),
};

export const draftStore: DraftStore = {
  load: () => loadDraft(draftItem),
  save: (draft) => saveDraft(draftItem, draft),
};

export const directoryStore: DirectoryStore = {
  load: () => loadDirectory(directoryItem),
  save: (people) => saveDirectory(directoryItem, people),
};

export const recentRepositoriesStore: RecentRepositoriesStore = {
  load: () => loadRecentRepositories(recentRepositoriesItem),
  record: (repository) => recordRepository(recentRepositoriesItem, repository),
};

export const tabStore: TabStore = {
  load: () => loadLastTab(lastTabItem),
  save: (tab) => saveLastTab(lastTabItem, tab),
};
