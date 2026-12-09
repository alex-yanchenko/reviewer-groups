import { QueryClientProvider } from "@tanstack/react-query";
import { createRoot } from "react-dom/client";
import { changesGroups, loadGroups, saveGroups, type StorageArea } from "../../groups/storage";
import type {
  ListReviewersReply,
  LookUpGroupReply,
  RemoveReviewersReply,
  RequestReviewReply,
} from "../../messages";
import {
  countOpenRequestsInTab,
  listReviewersInTab,
  lookUpGroupInTab,
  readActiveTab,
  removeReviewersInTab,
  requestReviewInTab,
} from "../../popup/activeTab";
import { App, type DirectoryStore, type DraftStore, type WatchedGroupStore } from "../../popup/App";
import { loadDirectory, saveDirectory } from "../../popup/directory";
import { loadDraft, saveDraft } from "../../popup/draft";
import { OpenRequestCounter } from "../../popup/openRequestCounter";
import { createPopupQueryClient } from "../../popup/queryClient";
import { rotationStore } from "../../popup/rotation";
import { directoryItem, draftItem, lastAskedItem } from "../../popup/storedItems";
import "../../popup/popup.css";

const syncArea: StorageArea = chrome.storage.sync;
const sessionArea: StorageArea = chrome.storage.session;

const store: WatchedGroupStore = {
  load: () => loadGroups(syncArea),
  save: (groups, deletedIds) => saveGroups(syncArea, groups, deletedIds),
  watch: (onChange) => {
    const listener = (changes: Record<string, chrome.storage.StorageChange>) => {
      if (changesGroups(Object.keys(changes))) onChange();
    };
    chrome.storage.sync.onChanged.addListener(listener);
    return () => chrome.storage.sync.onChanged.removeListener(listener);
  },
};

const drafts: DraftStore = {
  load: () => loadDraft(draftItem),
  save: (draft) => saveDraft(draftItem, draft),
};

const directory: DirectoryStore = {
  load: () => loadDirectory(directoryItem),
  save: (people) => saveDirectory(directoryItem, people),
};

const NO_TAB = { ok: false, error: "No active tab." } as const;

const mount = async () => {
  const container = document.getElementById("root");
  if (container === null) return;
  const tab = await readActiveTab();
  const popupTab = tab === null ? null : { id: tab.id, session: crypto.randomUUID() };
  const pullRequest = tab?.pullRequest ?? null;
  const requestReview = (members: string[], reRequest: string[]): Promise<RequestReviewReply> =>
    popupTab === null || pullRequest === null
      ? Promise.resolve(NO_TAB)
      : requestReviewInTab(popupTab, pullRequest, members, reRequest);
  const listReviewers = (query: string): Promise<ListReviewersReply> =>
    popupTab === null ? Promise.resolve(NO_TAB) : listReviewersInTab(popupTab, query);
  const lookUpGroup = (members: string[]): Promise<LookUpGroupReply> =>
    popupTab === null ? Promise.resolve(NO_TAB) : lookUpGroupInTab(popupTab, members);
  const removeReviewers = (members: string[]): Promise<RemoveReviewersReply> =>
    popupTab === null || pullRequest === null
      ? Promise.resolve(NO_TAB)
      : removeReviewersInTab(popupTab, pullRequest, members);
  const queryClient = createPopupQueryClient();
  const openRequests = new OpenRequestCounter({
    countInTab: (login) =>
      popupTab === null
        ? Promise.resolve({ ...NO_TAB, limited: false })
        : countOpenRequestsInTab(popupTab, login),
    area: sessionArea,
    queryClient,
  });
  createRoot(container).render(
    <QueryClientProvider client={queryClient}>
      <App
        store={store}
        drafts={drafts}
        directory={directory}
        newId={() => crypto.randomUUID()}
        pullRequest={pullRequest}
        requestReview={requestReview}
        listReviewers={listReviewers}
        lookUpGroup={lookUpGroup}
        openRequests={openRequests}
        rotation={rotationStore(lastAskedItem)}
        openOptions={() => void chrome.runtime.openOptionsPage()}
        removeReviewers={removeReviewers}
      />
    </QueryClientProvider>,
  );
};

void mount();
