import { QueryClientProvider } from "@tanstack/react-query";
import { act, renderHook } from "@testing-library/react";
import type { ReactNode } from "react";
import { describe, expect, it, vi } from "vitest";
import type { Group } from "../groups/group";
import type { StorageArea } from "../groups/storage";
import type {
  LastRequest,
  LookUpGroupReply,
  RemoveReviewersReply,
  RequestReviewReply,
  ReviewerCandidate,
  ReviewRequestOutcome,
} from "../messages";
import { OpenRequestCounter } from "./openRequestCounter";
import { pullRequestMemory } from "./pullRequestMemory";
import { createPopupQueryClient } from "./queryClient";
import type { AskedBefore, RotationStore } from "./rotation";
import { useRequests, type RequestTools } from "./useRequests";

const PULL_REQUEST = "northwind/storefront#482";

const payments: Group = { id: "payments", name: "Payments", members: ["priya-nair", "maya-kowalski"] };
const platform: Group = {
  id: "platform",
  name: "Platform",
  members: ["river-chen", "priya-nair", "sam-okafor"],
  ask: 2,
};

const sessionArea = () => {
  const stored: Record<string, unknown> = {};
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
  return area;
};

const outcome = (overrides: Partial<ReviewRequestOutcome>): ReviewRequestOutcome => ({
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

const candidate = (login: string, overrides: Partial<ReviewerCandidate> = {}): ReviewerCandidate => ({
  login,
  description: "",
  avatarUrl: null,
  team: false,
  requested: false,
  available: true,
  reviewState: null,
  ...overrides,
});

const fakePage = () => {
  let last: LastRequest | null = null;
  let answer: (reply: RequestReviewReply) => void = () => undefined;
  const requestReview = vi.fn<RequestTools["requestReview"]>((members) => {
    const started: LastRequest = { members, receivedAt: Date.now(), reply: null };
    last = started;
    return new Promise<RequestReviewReply>((resolve) => {
      answer = (reply) => {
        last = { ...started, reply };
        resolve(reply);
      };
    });
  });
  return {
    requestReview,
    readLastRequest: () => Promise.resolve(last),
    answer: (reply: RequestReviewReply) => answer(reply),
    forgetEverything: () => {
      last = null;
    },
    lastRequestBecomes: (request: LastRequest) => {
      last = request;
    },
  };
};

interface PopupOptions {
  session: StorageArea;
  page: ReturnType<typeof fakePage>;
  lookUpGroup?: RequestTools["lookUpGroup"];
  askedBefore?: AskedBefore;
  record?: RotationStore["record"];
}

const openPopup = ({ session, page, lookUpGroup, askedBefore = {}, record }: PopupOptions) => {
  const queryClient = createPopupQueryClient();
  const rotation = {
    load: vi.fn<RotationStore["load"]>().mockResolvedValue({}),
    record: vi.fn<RotationStore["record"]>(record ?? (() => Promise.resolve(askedBefore))),
    restore: vi.fn<RotationStore["restore"]>().mockResolvedValue(undefined),
  } satisfies RotationStore;
  const removeReviewers = vi.fn<RequestTools["removeReviewers"]>((members) =>
    Promise.resolve<RemoveReviewersReply>({
      ok: true,
      outcome: { removed: members, notRequested: [], unconfirmed: [], dropped: [] },
    }),
  );
  const tools: RequestTools = {
    requestReview: page.requestReview,
    lookUpGroup:
      lookUpGroup ?? (() => Promise.resolve<LookUpGroupReply>({ ok: true, author: null, members: [] })),
    removeReviewers,
    openRequests: new OpenRequestCounter({
      countInTab: () => Promise.resolve({ ok: true, count: 0 }),
      area: sessionArea(),
      queryClient,
    }),
    rotation,
    memory: pullRequestMemory(session, page.readLastRequest),
    pullRequest: PULL_REQUEST,
    onGone: () => undefined,
    onWritten: () => undefined,
  };
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  );
  const view = renderHook(() => useRequests(tools), { wrapper });
  return { ...view, rotation, removeReviewers };
};

const sendGroup = (popup: ReturnType<typeof openPopup>, group: Group) =>
  void act(() => void popup.result.current.send(group.id, { groups: [group], people: [] }, [], group.name));

describe("useRequests when an ask group has nobody left to pick", () => {
  it("says nobody new was requested and how many of the ask could be picked", async () => {
    const everyoneReviewed = (members: string[]) =>
      Promise.resolve<LookUpGroupReply>({
        ok: true,
        author: null,
        members: members.map((member) => ({
          member,
          candidate: candidate(member, { reviewState: "commented" }),
        })),
      });
    const page = fakePage();
    const popup = openPopup({ session: sessionArea(), page, lookUpGroup: everyoneReviewed });

    sendGroup(popup, platform);

    await vi.waitFor(() =>
      expect(popup.result.current.message).toEqual({
        headline: "Nobody new to request from Platform",
        details: "Only 0 of 2 could be picked from Platform.",
        tone: "done",
        removable: [],
      }),
    );
    expect(page.requestReview).not.toHaveBeenCalled();
  });
});

describe("useRequests when the popup closes while the request is being sent", () => {
  it("shows the page's outcome with its Remove when the popup reopens", async () => {
    const session = sessionArea();
    const page = fakePage();
    const first = openPopup({ session, page });
    sendGroup(first, payments);
    await vi.waitFor(() => expect(page.requestReview).toHaveBeenCalledTimes(1));
    first.unmount();
    page.answer({ ok: true, outcome: outcome({ added: ["priya-nair", "maya-kowalski"] }) });

    const reopened = openPopup({ session, page, askedBefore: { "priya-nair": 100, "maya-kowalski": null } });

    await vi.waitFor(() =>
      expect(reopened.result.current.message).toEqual({
        headline: "Requested priya-nair, maya-kowalski from Payments",
        details: "",
        tone: "done",
        removable: ["priya-nair", "maya-kowalski"],
      }),
    );
    expect(reopened.rotation.record.mock.calls).toEqual([[["priya-nair", "maya-kowalski"]]]);
  });

  it("keeps saying the popup closed when the page's last request is not the one sent", async () => {
    const session = sessionArea();
    const page = fakePage();
    const first = openPopup({ session, page });
    sendGroup(first, payments);
    await vi.waitFor(() => expect(page.requestReview).toHaveBeenCalledTimes(1));
    first.unmount();
    page.forgetEverything();

    const reopened = openPopup({ session, page });

    await vi.waitFor(() =>
      expect(reopened.result.current.message).toEqual({
        headline: "The popup closed while requesting from Payments",
        details: "Check the Reviewers box on the pull request for what was sent.",
        tone: "running",
        removable: [],
      }),
    );
    expect(reopened.rotation.record).not.toHaveBeenCalled();
  });

  it("keeps saying the popup closed while the page is still sending", async () => {
    const session = sessionArea();
    const page = fakePage();
    const first = openPopup({ session, page });
    sendGroup(first, payments);
    await vi.waitFor(() => expect(page.requestReview).toHaveBeenCalledTimes(1));
    first.unmount();

    const reopened = openPopup({ session, page });

    await vi.waitFor(() => expect(reopened.result.current.message?.tone).toBe("running"));
    expect(reopened.result.current.message?.removable).toEqual([]);
  });
});

describe("useRequests Remove after the popup reopens", () => {
  it("puts back when each removed person was last asked, as it stood before the request", async () => {
    const session = sessionArea();
    const page = fakePage();
    const first = openPopup({ session, page, askedBefore: { "priya-nair": 100, "maya-kowalski": null } });
    sendGroup(first, payments);
    await vi.waitFor(() => expect(page.requestReview).toHaveBeenCalledTimes(1));
    await act(async () => {
      page.answer({ ok: true, outcome: outcome({ added: ["priya-nair", "maya-kowalski"] }) });
      await Promise.resolve();
    });
    await vi.waitFor(() => expect(first.result.current.message?.removable).toHaveLength(2));
    first.unmount();

    const reopened = openPopup({ session, page });
    await vi.waitFor(() => expect(reopened.result.current.message?.removable).toHaveLength(2));
    await act(() => reopened.result.current.remove());

    expect(reopened.removeReviewers.mock.calls).toEqual([[["priya-nair", "maya-kowalski"]]]);
    expect(reopened.rotation.restore.mock.calls).toEqual([[{ "priya-nair": 100, "maya-kowalski": null }]]);
  });

  it("waits for the record of when each person was last asked before putting it back", async () => {
    const page = fakePage();
    let settle: (value: AskedBefore) => void = () => undefined;
    const popup = openPopup({
      session: sessionArea(),
      page,
      record: () => new Promise<AskedBefore>((resolve) => (settle = resolve)),
    });
    sendGroup(popup, payments);
    await vi.waitFor(() => expect(page.requestReview).toHaveBeenCalledTimes(1));
    await act(async () => {
      page.answer({ ok: true, outcome: outcome({ added: ["priya-nair", "maya-kowalski"] }) });
      await Promise.resolve();
    });
    await vi.waitFor(() => expect(popup.result.current.message?.removable).toHaveLength(2));

    const removing = act(() => popup.result.current.remove());
    await vi.waitFor(() => expect(popup.removeReviewers).toHaveBeenCalledTimes(1));
    settle({ "priya-nair": 100, "maya-kowalski": null });
    await removing;

    expect(popup.rotation.restore.mock.calls).toEqual([[{ "priya-nair": 100, "maya-kowalski": null }]]);
  });
});

describe("useRequests keeping the outcome across a popup close", () => {
  it("saves the outcome as finished before the record of when each person was last asked settles", async () => {
    const session = sessionArea();
    const page = fakePage();
    const first = openPopup({
      session,
      page,
      record: () => new Promise<AskedBefore>(() => undefined),
    });
    sendGroup(first, payments);
    await vi.waitFor(() => expect(page.requestReview).toHaveBeenCalledTimes(1));
    await act(async () => {
      page.answer({ ok: true, outcome: outcome({ added: ["priya-nair", "maya-kowalski"] }) });
      await Promise.resolve();
    });
    await vi.waitFor(() => expect(first.result.current.message?.removable).toHaveLength(2));
    first.unmount();

    const kept = await pullRequestMemory(session, page.readLastRequest).loadOutcome(PULL_REQUEST);

    expect(kept).toEqual({
      message: {
        headline: "Requested priya-nair, maya-kowalski from Payments",
        details: "",
        tone: "done",
        removable: ["priya-nair", "maya-kowalski"],
      },
      askedBefore: {},
      sending: null,
    });
  });

  it("does not record again when the popup reopens after the outcome was saved", async () => {
    const session = sessionArea();
    const page = fakePage();
    const first = openPopup({
      session,
      page,
      record: () => new Promise<AskedBefore>(() => undefined),
    });
    sendGroup(first, payments);
    await vi.waitFor(() => expect(page.requestReview).toHaveBeenCalledTimes(1));
    await act(async () => {
      page.answer({ ok: true, outcome: outcome({ added: ["priya-nair", "maya-kowalski"] }) });
      await Promise.resolve();
    });
    await vi.waitFor(() => expect(first.result.current.message?.removable).toHaveLength(2));
    first.unmount();

    const reopened = openPopup({ session, page });
    await vi.waitFor(() => expect(reopened.result.current.message?.removable).toHaveLength(2));

    expect(reopened.rotation.record).not.toHaveBeenCalled();
  });
});

describe("useRequests when the page's last request is not the one sent", () => {
  const stillClosedMessage = {
    headline: "The popup closed while requesting from Payments",
    details: "Check the Reviewers box on the pull request for what was sent.",
    tone: "running",
    removable: [],
  };

  it("does not show a reply to a request for different members as the outcome", async () => {
    const session = sessionArea();
    const page = fakePage();
    const first = openPopup({ session, page });
    sendGroup(first, payments);
    await vi.waitFor(() => expect(page.requestReview).toHaveBeenCalledTimes(1));
    first.unmount();
    page.lastRequestBecomes({
      members: ["river-chen"],
      receivedAt: Date.now() + 1_000,
      reply: { ok: true, outcome: outcome({ added: ["river-chen"] }) },
    });

    const reopened = openPopup({ session, page });

    await vi.waitFor(() => expect(reopened.result.current.message).toEqual(stillClosedMessage));
    expect(reopened.rotation.record).not.toHaveBeenCalled();
  });

  it("does not show a reply that arrived before the request was sent as the outcome", async () => {
    const session = sessionArea();
    const page = fakePage();
    const first = openPopup({ session, page });
    sendGroup(first, payments);
    await vi.waitFor(() => expect(page.requestReview).toHaveBeenCalledTimes(1));
    first.unmount();
    page.lastRequestBecomes({
      members: ["priya-nair", "maya-kowalski"],
      receivedAt: 1,
      reply: { ok: true, outcome: outcome({ added: ["priya-nair", "maya-kowalski"] }) },
    });

    const reopened = openPopup({ session, page });

    await vi.waitFor(() => expect(reopened.result.current.message).toEqual(stillClosedMessage));
    expect(reopened.rotation.record).not.toHaveBeenCalled();
  });
});
