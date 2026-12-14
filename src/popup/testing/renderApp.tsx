import { PersistQueryClientProvider } from "@tanstack/react-query-persist-client";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { vi } from "vitest";
import type { Group } from "../../groups/group";
import type { StorageArea } from "../../groups/storage";
import type {
  CountOpenRequestsReply,
  ListReviewersReply,
  LookUpGroupReply,
  RemoveReviewersReply,
  ReviewerCandidate,
  ReviewRequestOutcome,
} from "../../messages";
import { App, type AppProps, type DirectoryStore, type DraftStore, type WatchedGroupStore } from "../App";
import { EMPTY_DIRECTORY, type Directory } from "../directory";
import { EMPTY_DRAFT, type Draft } from "../draft";
import type { PopupTab, TabStore } from "../lastTab";
import { OpenRequestCounter } from "../openRequestCounter";
import { pullRequestMemory } from "../pullRequestMemory";
import type { RecentRepositoriesStore } from "../recentRepositories";
import { createPopupQueryClient } from "../queryClient";
import { reviewerListCache } from "../reviewerListCache";
import type { RepoOrderStore } from "../useRepoOrder";
import type { AskedBefore, RotationStore } from "../rotation";

export const candidate = (login: string, overrides: Partial<ReviewerCandidate> = {}): ReviewerCandidate => ({
  login,
  description: "",
  avatarUrl: null,
  team: login.includes("/"),
  requested: false,
  available: true,
  reviewState: null,
  ...overrides,
});

export const outcome = (overrides: Partial<ReviewRequestOutcome>): ReviewRequestOutcome => ({
  added: [],
  alreadyRequested: [],
  unavailable: [],
  notFound: [],
  unconfirmed: [],
  dropped: [],
  gone: [],
  skippedReviewed: [],
  ...overrides,
});

export const PULL_REQUEST = "northwind/storefront#482";

export const onThePullRequest: Extract<ListReviewersReply, { ok: true }> = {
  ok: true,
  candidates: [
    candidate("leo-martins", { description: "Leo Martins", requested: true }),
    candidate("sam-okafor", { description: "Sam Okafor", reviewState: "approved" }),
    candidate("river-chen", { description: "River Chen", reviewState: "changesRequested" }),
    candidate("priya-nair", { description: "Priya Nair", reviewState: "commented" }),
    candidate("maya-kowalski", { description: "Maya Kowalski" }),
    candidate("noor-haddad", { description: "Noor Haddad" }),
    candidate("tomas-marin", { description: "Tomas Marin" }),
    candidate("ada-park", { description: "Ada Park" }),
    candidate("northwind/frontend", { description: "Frontend team" }),
  ],
  reviewed: [
    { login: "sam-okafor", reviewState: "approved", requested: false },
    { login: "river-chen", reviewState: "changesRequested", requested: false },
    { login: "priya-nair", reviewState: "commented", requested: false },
  ],
};

export const platform: Group = {
  id: "platform",
  name: "Platform",
  members: [
    "river-chen",
    "priya-nair",
    "sam-okafor",
    "maya-kowalski",
    "noor-haddad",
    "leo-martins",
    "northwind/frontend",
  ],
  ask: 3,
  repos: ["northwind/storefront"],
};
export const web: Group = {
  id: "web",
  name: "Storefront web",
  members: ["leo-martins", "maya-kowalski", "tomas-marin"],
  repos: ["northwind/storefront"],
};
export const frontend: Group = { id: "frontend", name: "Frontend", members: ["river-chen", "priya-nair"] };
export const payments: Group = {
  id: "payments",
  name: "Payments",
  members: ["priya-nair", "sam-okafor", "maya-kowalski"],
};
export const oncall: Group = {
  id: "oncall",
  name: "On call this week",
  members: ["sam-okafor", "maya-kowalski", "noor-haddad", "leo-martins"],
};
export const mobile: Group = {
  id: "mobile",
  name: "Mobile",
  members: ["maya-kowalski", "noor-haddad", "tomas-marin", "ada-park"],
};
export const dataPlatform: Group = {
  id: "data",
  name: "Data platform",
  members: ["noor-haddad", "leo-martins"],
};
export const docs: Group = {
  id: "docs",
  name: "Docs",
  members: ["sam-okafor", "maya-kowalski", "noor-haddad"],
};

export const memoryArea = (initial: Record<string, unknown> = {}) => {
  const stored: Record<string, unknown> = { ...initial };
  const area: StorageArea = {
    get: (key) => Promise.resolve(key === null ? { ...stored } : { [key]: stored[key] }),
    set: (items) => {
      Object.assign(stored, items);
      return Promise.resolve();
    },
    remove: (keys) => {
      for (const key of keys) Reflect.deleteProperty(stored, key);
      return Promise.resolve();
    },
  };
  return { area, stored };
};

export interface RenderOptions {
  groups?: Group[];
  unreadable?: number;
  loadFailure?: Error;
  saveFailure?: Error;
  pullRequest?: string | null;
  candidates?: ListReviewersReply;
  searches?: Record<string, ReviewerCandidate[]>;
  draft?: Draft;
  directory?: Directory;
  requestReview?: AppProps["requestReview"];
  openRequestCounts?: Record<string, number>;
  countReply?: (login: string) => Promise<CountOpenRequestsReply>;
  lookUpGroup?: AppProps["lookUpGroup"];
  lastAsked?: Record<string, number>;
  lastAskedBefore?: AskedBefore;
  removeReviewers?: AppProps["removeReviewers"];
  session?: StorageArea;
  repoOrders?: Record<string, string[]>;
  loadRepoOrder?: RepoOrderStore["load"];
  lastTab?: PopupTab | Promise<PopupTab>;
  recentRepositories?: string[];
  listing?: (query: string) => Promise<ListReviewersReply>;
}

const removingEveryone = (members: string[]): Promise<RemoveReviewersReply> =>
  Promise.resolve({
    ok: true,
    outcome: { removed: members, notRequested: [], unconfirmed: [], dropped: [] },
  });

const lookingUpFrom =
  (reply: ListReviewersReply) =>
  (members: string[]): Promise<LookUpGroupReply> =>
    Promise.resolve({
      ok: true,
      author: null,
      members: members.map((member) => ({
        member,
        candidate: (reply.ok ? reply.candidates : []).find((found) => found.login === member) ?? null,
      })),
    });

const countingFrom = (counts: Record<string, number>) => (login: string) =>
  Promise.resolve<CountOpenRequestsReply>({ ok: true, count: counts[login] ?? 0 });

export const renderApp = ({
  groups = [],
  unreadable = 0,
  loadFailure,
  saveFailure,
  pullRequest = PULL_REQUEST,
  candidates = onThePullRequest,
  searches = {},
  draft = EMPTY_DRAFT,
  directory = EMPTY_DIRECTORY,
  requestReview = vi.fn<AppProps["requestReview"]>(),
  openRequestCounts = {},
  countReply,
  lookUpGroup = lookingUpFrom(candidates),
  lastAsked = {},
  lastAskedBefore = {},
  removeReviewers = vi.fn<AppProps["removeReviewers"]>(removingEveryone),
  session = memoryArea().area,
  repoOrders = {},
  loadRepoOrder,
  lastTab = "groups",
  recentRepositories = [],
  listing,
}: RenderOptions = {}) => {
  const recentStore = {
    load: vi.fn<RecentRepositoriesStore["load"]>().mockResolvedValue(recentRepositories),
    record: vi.fn<RecentRepositoriesStore["record"]>().mockResolvedValue(recentRepositories),
  } satisfies RecentRepositoriesStore;
  const openOptions = vi.fn<() => void>();
  const recordAsked = vi.fn<RotationStore["record"]>().mockResolvedValue(lastAskedBefore);
  const restoreAsked = vi.fn<RotationStore["restore"]>().mockResolvedValue(undefined);
  const rotation: RotationStore = {
    load: () => Promise.resolve(lastAsked),
    record: recordAsked,
    restore: restoreAsked,
  };
  const countInTab = vi
    .fn<(login: string) => Promise<CountOpenRequestsReply>>()
    .mockImplementation(countReply ?? countingFrom(openRequestCounts));
  const queryClient = createPopupQueryClient();
  const openRequests = new OpenRequestCounter({ countInTab, area: memoryArea().area, queryClient });
  const directoryStore = {
    load: vi.fn<DirectoryStore["load"]>().mockResolvedValue(directory),
    save: vi.fn<DirectoryStore["save"]>().mockResolvedValue(undefined),
  } satisfies DirectoryStore;
  const save = vi.fn<WatchedGroupStore["save"]>();
  if (saveFailure === undefined) save.mockResolvedValue(undefined);
  else save.mockRejectedValueOnce(saveFailure);
  const load = vi.fn<WatchedGroupStore["load"]>();
  if (loadFailure === undefined) {
    load.mockResolvedValue({
      groups,
      unreadable,
      unreadableNames: Array.from({ length: unreadable }, (_, index) => `group ${index + 1}`),
    });
  } else load.mockRejectedValue(loadFailure);
  const store = { load, save, watch: () => () => undefined } satisfies WatchedGroupStore;
  const drafts = {
    load: vi.fn<DraftStore["load"]>().mockResolvedValue(draft),
    save: vi.fn<DraftStore["save"]>().mockResolvedValue(undefined),
  } satisfies DraftStore;
  const repoOrderStore = {
    load: vi.fn<RepoOrderStore["load"]>(
      loadRepoOrder ?? ((repository) => Promise.resolve(repoOrders[repository.toLowerCase()] ?? [])),
    ),
    save: vi.fn<RepoOrderStore["save"]>().mockResolvedValue(undefined),
    watch: () => () => undefined,
  } satisfies RepoOrderStore;
  const tabStore = {
    load: vi.fn<TabStore["load"]>().mockReturnValue(Promise.resolve(lastTab)),
    save: vi.fn<TabStore["save"]>().mockResolvedValue(undefined),
  } satisfies TabStore;
  let requestsSent = 0;
  const countedRequest: AppProps["requestReview"] = (members, reRequest) => {
    requestsSent += 1;
    return requestReview(members, reRequest);
  };
  const listReviewers = vi
    .fn<(query: string) => Promise<ListReviewersReply>>()
    .mockImplementation(
      listing ??
        ((query) =>
          Promise.resolve(
            query === "" ? candidates : { ok: true, candidates: searches[query] ?? [], reviewed: [] },
          )),
    );
  const view = render(
    <PersistQueryClientProvider client={queryClient} persistOptions={reviewerListCache(session, "test")}>
      <App
        store={store}
        drafts={drafts}
        directory={directoryStore}
        repoOrders={repoOrderStore}
        memory={pullRequestMemory(session)}
        lastTab={tabStore}
        recentRepositories={recentStore}
        requestReview={countedRequest}
        listReviewers={listReviewers}
        openRequests={openRequests}
        lookUpGroup={lookUpGroup}
        rotation={rotation}
        openOptions={openOptions}
        removeReviewers={removeReviewers}
        newId={() => "new-id"}
        pullRequest={pullRequest}
      />
    </PersistQueryClientProvider>,
  );
  return {
    save,
    saveDraft: drafts.save,
    saveDirectory: directoryStore.save,
    saveRepoOrder: repoOrderStore.save,
    saveLastTab: tabStore.save,
    recordRepository: recentStore.record,
    listReviewers,
    requestReview,
    removeReviewers,
    countInTab,
    openRequests,
    recordAsked,
    restoreAsked,
    openOptions,
    requestsSent: () => requestsSent,
    unmount: view.unmount,
  };
};

export const groupRow = (name: string) => screen.findByRole("listitem", { name });

export const section = (name: string) => screen.findByRole("region", { name });

export const namesIn = async (sectionName: string) =>
  within(await section(sectionName))
    .queryAllByRole("listitem")
    .map((row) => row.getAttribute("aria-label"));

export const groupBox = (name: string) => new RegExp(`^${name}(, [^,]+)?$`);

export const tickGroup = async (name: string) =>
  fireEvent.click(await screen.findByRole("checkbox", { name: groupBox(name) }));

export const openMenu = async (name: string) =>
  fireEvent.click(await screen.findByRole("button", { name: `More actions for ${name}` }));

export const chooseFromMenu = (item: string) => fireEvent.click(screen.getByRole("menuitem", { name: item }));

export const footer = () => screen.findByRole("region", { name: "Selection" });

export const strip = () => screen.findByRole("status");
