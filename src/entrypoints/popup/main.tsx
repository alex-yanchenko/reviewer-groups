import { PersistQueryClientProvider } from "@tanstack/react-query-persist-client";
import { createRoot } from "react-dom/client";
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
import { App } from "../../popup/App";
import { readLastRequestInTab } from "../../popup/lastRequest";
import { OpenRequestCounter } from "../../popup/openRequestCounter";
import { capPopupAtZoom, readPopupZoom } from "../../popup/popupHeight";
import { pullRequestMemory } from "../../popup/pullRequestMemory";
import { createPopupQueryClient } from "../../popup/queryClient";
import { reviewerListCache } from "../../popup/reviewerListCache";
import { rotationStore } from "../../popup/rotation";
import { lastAskedItem } from "../../popup/storedItems";
import "../../popup/popup.css";
import {
  directoryStore,
  draftStore,
  groupStore,
  recentRepositoriesStore,
  repoOrderStore,
  sessionArea,
  tabStore,
} from "./stores";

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
    <PersistQueryClientProvider
      client={queryClient}
      persistOptions={reviewerListCache(sessionArea, chrome.runtime.getManifest().version)}
    >
      <App
        store={groupStore}
        drafts={draftStore}
        directory={directoryStore}
        repoOrders={repoOrderStore}
        memory={pullRequestMemory(sessionArea, (open) =>
          popupTab === null ? Promise.resolve(null) : readLastRequestInTab(popupTab, open),
        )}
        lastTab={tabStore}
        recentRepositories={recentRepositoriesStore}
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
    </PersistQueryClientProvider>,
  );
};

void readPopupZoom().then((zoom) => {
  capPopupAtZoom(document.documentElement, zoom);
  return mount();
});
