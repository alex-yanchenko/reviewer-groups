import { describe, expect, it, vi } from "vitest";
import type { Group } from "../groups/group";
import type { LookUpGroupReply, ReviewerCandidate, ReviewRequestOutcome } from "../messages";
import type { PullRequestReviews } from "./groupHints";
import {
  describeSelection,
  describeSend,
  planSelection,
  requestCount,
  reRequestChoices,
  resolveRequest,
  type ResolveDependencies,
} from "./requestPlan";

const onThePullRequest: PullRequestReviews = {
  requested: ["leo-martins"],
  reviewed: [
    { login: "sam-okafor", reviewState: "approved" },
    { login: "river-chen", reviewState: "changesRequested" },
    { login: "priya-nair", reviewState: "commented" },
  ],
};

const group = (name: string, members: string[], ask?: number): Group => ({
  id: name.toLowerCase(),
  name,
  members,
  ...(ask === undefined ? {} : { ask }),
});

const platform = group(
  "Platform",
  [
    "river-chen",
    "priya-nair",
    "sam-okafor",
    "maya-kowalski",
    "noor-haddad",
    "leo-martins",
    "northwind/frontend",
  ],
  3,
);
const frontend = group("Frontend", ["river-chen", "priya-nair"]);
const payments = group("Payments", ["priya-nair", "sam-okafor", "maya-kowalski"]);
const docs = group("Docs", ["sam-okafor", "maya-kowalski", "noor-haddad"]);
const dataPlatform = group("Data platform", ["noor-haddad", "leo-martins"]);

describe("planSelection", () => {
  it("names the one new person and everyone who already reviewed across the ticked groups", () => {
    const plan = planSelection({ groups: [frontend, payments], people: [] }, onThePullRequest);

    expect(plan).toEqual({
      fixedNew: ["maya-kowalski"],
      alreadyRequested: [],
      reviewed: [
        { login: "river-chen", reviewState: "changesRequested" },
        { login: "priya-nair", reviewState: "commented" },
        { login: "sam-okafor", reviewState: "approved" },
      ],
      reRequestedByName: [],
      asks: [],
    });
    expect(reRequestChoices(plan)).toEqual({
      others: [
        { login: "river-chen", reviewState: "changesRequested" },
        { login: "priya-nair", reviewState: "commented" },
      ],
      approvers: [{ login: "sam-okafor", reviewState: "approved" }],
    });
  });

  it("counts someone in two ticked groups once", () => {
    expect(planSelection({ groups: [payments, docs], people: [] }, onThePullRequest).fixedNew).toEqual([
      "maya-kowalski",
      "noor-haddad",
    ]);
  });

  it("adds the people ticked by name, and names who is already requested", () => {
    const plan = planSelection({ groups: [], people: ["ada-park", "Leo-Martins"] }, onThePullRequest);

    expect([plan.fixedNew, plan.alreadyRequested]).toEqual([["ada-park"], ["Leo-Martins"]]);
  });

  it("leaves an ask group's picks to send time, less its members already requested or already going", () => {
    const plan = planSelection({ groups: [platform, dataPlatform], people: [] }, onThePullRequest);

    expect(plan.fixedNew).toEqual(["noor-haddad"]);
    expect(plan.asks).toEqual([{ group: platform, room: 1 }]);
    expect(requestCount(plan, ["river-chen"])).toBe(3);
  });
});

describe("planSelection for a reviewed person ticked by name", () => {
  it("re-requests them without a box, and counts them", () => {
    const plan = planSelection({ groups: [], people: ["priya-nair", "ada-park"] }, onThePullRequest);

    expect(plan).toEqual({
      fixedNew: ["ada-park"],
      alreadyRequested: [],
      reviewed: [{ login: "priya-nair", reviewState: "commented" }],
      reRequestedByName: [{ login: "priya-nair", reviewState: "commented" }],
      asks: [],
    });
    expect(reRequestChoices(plan)).toEqual({ others: [], approvers: [] });
    expect(requestCount(plan, [])).toBe(2);
  });

  it("leaves a reviewed member of a ticked group to the boxes", () => {
    const plan = planSelection({ groups: [frontend], people: ["ada-park"] }, onThePullRequest);

    expect(plan.reRequestedByName).toEqual([]);
    expect(reRequestChoices(plan)).toEqual({
      others: [
        { login: "river-chen", reviewState: "changesRequested" },
        { login: "priya-nair", reviewState: "commented" },
      ],
      approvers: [],
    });
  });

  it("names someone in a ticked group and by name once, and keeps them out of the boxes", () => {
    const plan = planSelection({ groups: [payments], people: ["Priya-Nair"] }, onThePullRequest);

    expect(plan.reRequestedByName).toEqual([{ login: "Priya-Nair", reviewState: "commented" }]);
    expect(reRequestChoices(plan)).toEqual({
      others: [],
      approvers: [{ login: "sam-okafor", reviewState: "approved" }],
    });
    expect(requestCount(plan, [])).toBe(2);
  });
});

describe("describeSelection", () => {
  it("names ticked groups, counts ticked people, and counts both when both are ticked", () => {
    expect([
      describeSelection({ groups: [frontend, payments], people: [] }),
      describeSelection({ groups: [], people: ["ada-park"] }),
      describeSelection({ groups: [], people: ["ada-park", "tomas-marin"] }),
      describeSelection({ groups: [frontend, payments], people: ["ada-park"] }),
      describeSelection({ groups: [frontend], people: ["ada-park", "tomas-marin"] }),
    ]).toEqual(["Frontend + Payments", "1 person", "2 people", "2 groups + 1 person", "1 group + 2 people"]);
  });
});

const person = (login: string, overrides: Partial<ReviewerCandidate> = {}): ReviewerCandidate => ({
  login,
  description: "",
  avatarUrl: null,
  team: login.includes("/"),
  requested: false,
  available: true,
  reviewState: null,
  ...overrides,
});

const platformLookup: LookUpGroupReply = {
  ok: true,
  author: "ada-park",
  members: [
    { member: "river-chen", candidate: person("river-chen", { reviewState: "changesRequested" }) },
    { member: "priya-nair", candidate: person("priya-nair", { reviewState: "commented" }) },
    { member: "sam-okafor", candidate: person("sam-okafor", { reviewState: "approved" }) },
    { member: "maya-kowalski", candidate: person("maya-kowalski") },
    { member: "noor-haddad", candidate: person("noor-haddad") },
    { member: "leo-martins", candidate: person("leo-martins", { requested: true }) },
    { member: "northwind/frontend", candidate: person("northwind/frontend") },
  ],
};

const dependencies = (overrides: Partial<ResolveDependencies> = {}): ResolveDependencies => ({
  lookUp: vi.fn<ResolveDependencies["lookUp"]>().mockResolvedValue(platformLookup),
  count: (login) =>
    Promise.resolve(({ "maya-kowalski": 3, "noor-haddad": 0 } as Record<string, number>)[login] ?? null),
  lastAsked: {},
  ...overrides,
});

describe("resolveRequest", () => {
  it("sends every member of a group that asks everyone, with nothing to look up", async () => {
    const lookUp = vi.fn<ResolveDependencies["lookUp"]>();

    expect(
      await resolveRequest({ groups: [payments, docs], people: ["ada-park"] }, [], dependencies({ lookUp })),
    ).toEqual({
      ok: true,
      members: ["priya-nair", "sam-okafor", "maya-kowalski", "noor-haddad", "ada-park"],
      reRequest: [],
      picks: [],
    });
    expect(lookUp).not.toHaveBeenCalled();
  });

  it("picks an ask group's number by fewest open requests, after the requested, and sends only the picks", async () => {
    expect(await resolveRequest({ groups: [platform], people: [] }, [], dependencies())).toEqual({
      ok: true,
      members: ["noor-haddad", "maya-kowalski"],
      reRequest: [],
      picks: [
        {
          groupName: "Platform",
          wanted: 2,
          picked: [
            { login: "noor-haddad", openRequests: 0 },
            { login: "maya-kowalski", openRequests: 3 },
          ],
        },
      ],
    });
  });

  it("counts members already going in the same request toward an ask, and picks only the rest", async () => {
    expect(
      await resolveRequest({ groups: [platform, dataPlatform], people: [] }, [], dependencies()),
    ).toEqual({
      ok: true,
      members: ["noor-haddad", "leo-martins", "maya-kowalski"],
      reRequest: [],
      picks: [{ groupName: "Platform", wanted: 1, picked: [{ login: "maya-kowalski", openRequests: 3 }] }],
    });
  });

  it("adds the reviewers ticked to re-request on top of an ask's number", async () => {
    const resolved = await resolveRequest({ groups: [platform], people: [] }, ["river-chen"], dependencies());

    expect(resolved).toEqual({
      ok: true,
      members: ["noor-haddad", "maya-kowalski", "river-chen"],
      reRequest: ["river-chen"],
      picks: [
        {
          groupName: "Platform",
          wanted: 2,
          picked: [
            { login: "noor-haddad", openRequests: 0 },
            { login: "maya-kowalski", openRequests: 3 },
          ],
        },
      ],
    });
  });

  it("sends nothing when looking up an ask group fails", async () => {
    const lookUp = vi
      .fn<ResolveDependencies["lookUp"]>()
      .mockResolvedValue({ ok: false, error: "Sign in to GitHub in this tab to request reviews." });

    expect(
      await resolveRequest({ groups: [payments, platform], people: [] }, [], dependencies({ lookUp })),
    ).toEqual({
      ok: false,
      error: "Sign in to GitHub in this tab to request reviews.",
    });
  });
});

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

describe("describeSend", () => {
  it("says who was requested from what, how many were skipped for having reviewed, and names them", () => {
    expect(
      describeSend(
        outcome({
          added: ["maya-kowalski"],
          skippedReviewed: [
            { login: "priya-nair", reviewState: "commented" },
            { login: "sam-okafor", reviewState: "approved" },
          ],
        }),
        "Payments",
        [],
      ),
    ).toEqual({
      headline: "Requested maya-kowalski from Payments · skipped 2 who reviewed",
      details: "Skipped who already reviewed: priya-nair (commented), sam-okafor (approved).",
    });
  });

  it("says plainly when nobody new was requested", () => {
    expect(describeSend(outcome({ alreadyRequested: ["leo-martins"] }), "Data platform", [])).toEqual({
      headline: "Nobody new to request from Data platform",
      details: "Already requested: leo-martins.",
    });
  });

  it("names an ask group's picks with their open requests, and says when fewer could be picked", () => {
    expect(
      describeSend(outcome({ added: ["noor-haddad"], notFound: ["maya-kowalski"] }), "Platform", [
        {
          groupName: "Platform",
          wanted: 3,
          picked: [
            { login: "noor-haddad", openRequests: 0 },
            { login: "maya-kowalski", openRequests: null },
          ],
        },
      ]),
    ).toEqual({
      headline: "Requested noor-haddad from Platform",
      details:
        "Picked from Platform by review load: noor-haddad (0 open), maya-kowalski (count unknown). Only 2 of 3 could be picked from Platform. Not a reviewer option on this PR: maya-kowalski.",
    });
  });

  it("leaves out of an ask group's picks anyone the write skipped for having reviewed, and counts the shortfall", () => {
    expect(
      describeSend(
        outcome({
          added: ["noor-haddad"],
          skippedReviewed: [{ login: "Maya-Kowalski", reviewState: "commented" }],
        }),
        "Platform",
        [
          {
            groupName: "Platform",
            wanted: 2,
            picked: [
              { login: "noor-haddad", openRequests: 0 },
              { login: "maya-kowalski", openRequests: 1 },
            ],
          },
        ],
      ),
    ).toEqual({
      headline: "Requested noor-haddad from Platform · skipped 1 who reviewed",
      details:
        "Picked from Platform by review load: noor-haddad (0 open). Only 1 of 2 could be picked from Platform. Skipped who already reviewed: Maya-Kowalski (commented).",
    });
  });
});
