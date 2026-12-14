import { describe, expect, it } from "vitest";
import type { Group } from "../groups/group";
import {
  countLabel,
  describeHint,
  hintFor,
  reviewsFrom,
  standingOf,
  type PullRequestReviews,
} from "./groupHints";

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

describe("reviewsFrom", () => {
  it("takes the requested people from the empty search and the reviews of people not requested again", () => {
    expect(
      reviewsFrom({
        candidates: [
          { login: "leo-martins", requested: true },
          { login: "river-chen", requested: true },
          { login: "ada-park", requested: false },
        ],
        reviewed: [
          { login: "river-chen", reviewState: "changesRequested", requested: true },
          { login: "sam-okafor", reviewState: "approved", requested: false },
        ],
      }),
    ).toEqual({
      requested: ["leo-martins", "river-chen"],
      reviewed: [{ login: "sam-okafor", reviewState: "approved" }],
    });
  });
});

describe("standingOf and hintFor", () => {
  it("says how many reviewed, with the first one's review, when the group still adds someone", () => {
    const payments = group("Payments", ["priya-nair", "sam-okafor", "maya-kowalski"]);

    const standing = standingOf(payments, onThePullRequest);

    expect(standing).toEqual({
      requested: [],
      reviewed: [
        { login: "priya-nair", reviewState: "commented" },
        { login: "sam-okafor", reviewState: "approved" },
      ],
      wouldAsk: 1,
      onIt: false,
    });
    expect(hintFor(standing)).toEqual({ kind: "reviewed", count: 2, reviewState: "commented" });
  });

  it("says On it when everyone the group would ask is already requested or reviewed", () => {
    const frontend = group("Frontend", ["River-Chen", "priya-nair", "leo-martins"]);

    const standing = standingOf(frontend, onThePullRequest);

    expect(standing.onIt).toBe(true);
    expect(hintFor(standing)).toEqual({ kind: "none" });
  });

  it("counts the requested toward an ask, and asks the rest of the number", () => {
    const standing = standingOf(platform, onThePullRequest);

    expect(standing).toEqual({
      requested: ["leo-martins"],
      reviewed: [
        { login: "river-chen", reviewState: "changesRequested" },
        { login: "priya-nair", reviewState: "commented" },
        { login: "sam-okafor", reviewState: "approved" },
      ],
      wouldAsk: 2,
      onIt: false,
    });
  });

  it("says On it for an ask group whose number is already requested", () => {
    expect(standingOf(group("Data platform", ["noor-haddad", "leo-martins"], 1), onThePullRequest).onIt).toBe(
      true,
    );
  });

  it("says how many are requested when nobody in the group reviewed", () => {
    const standing = standingOf(group("Data platform", ["noor-haddad", "leo-martins"]), onThePullRequest);

    expect(hintFor(standing)).toEqual({ kind: "requested", count: 1 });
  });

  it("gives no hint for a group nobody on the pull request belongs to", () => {
    const standing = standingOf(group("Security", ["ada-park", "tomas-marin"]), onThePullRequest);

    expect([standing.wouldAsk, hintFor(standing)]).toEqual([2, { kind: "none" }]);
  });
});

describe("countLabel", () => {
  it("shows ask over members for a group that asks some, and a plain count otherwise", () => {
    expect([
      countLabel(platform),
      countLabel(group("Payments", ["priya-nair", "sam-okafor"])),
      countLabel(group("Docs", ["sam-okafor", "maya-kowalski"], 2)),
    ]).toEqual([
      { text: "3/7", title: "Asks 3 of 7", name: "3 of 7 asked" },
      { text: "2", title: "2 members", name: "2 people" },
      { text: "2", title: "2 members", name: "2 people" },
    ]);
  });

  it("names a single member as one person", () => {
    expect(countLabel(group("Solo", ["sam-okafor"]))).toEqual({
      text: "1",
      title: "1 member",
      name: "1 person",
    });
  });
});

describe("describeHint", () => {
  it("says how many reviewed or were requested, and nothing when there is no hint", () => {
    expect([
      describeHint({ kind: "reviewed", count: 2, reviewState: "commented" }),
      describeHint({ kind: "requested", count: 1 }),
      describeHint({ kind: "none" }),
    ]).toEqual(["2 reviewed", "1 requested", ""]);
  });
});
