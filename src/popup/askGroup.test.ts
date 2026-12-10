import { describe, expect, it, vi } from "vitest";
import type { Group } from "../groups/group";
import type { ReviewerCandidate } from "../messages";
import { asksSome, pickFromGroup, type GroupLookup } from "./askGroup";

const person = (login: string, overrides: Partial<ReviewerCandidate> = {}): ReviewerCandidate => ({
  login,
  description: "",
  avatarUrl: null,
  team: false,
  requested: false,
  available: true,
  reviewState: null,
  ...overrides,
});

const lookupOf = (candidates: (ReviewerCandidate | string)[], author: string | null = null): GroupLookup => ({
  author,
  members: candidates.map((entry) =>
    typeof entry === "string"
      ? { member: entry, candidate: null }
      : { member: entry.login, candidate: entry },
  ),
});

const pick = ({
  ask,
  candidates,
  author = null,
  counts = {},
  lastAsked = {},
  taken = [],
}: {
  ask: number;
  candidates: (ReviewerCandidate | string)[];
  author?: string | null;
  counts?: Record<string, number | null>;
  lastAsked?: Record<string, number>;
  taken?: string[];
}) => {
  const count = vi.fn((login: string) => Promise.resolve(counts[login] ?? null));
  const group: Group = {
    id: "platform",
    name: "Platform",
    members: candidates.map((entry) => (typeof entry === "string" ? entry : entry.login)),
    ask,
  };
  return { picked: pickFromGroup(group, lookupOf(candidates, author), taken, { count, lastAsked }), count };
};

describe("pickFromGroup", () => {
  it("picks the members with the fewest open review requests", async () => {
    const { picked } = pick({
      ask: 2,
      candidates: [person("river-chen"), person("priya-nair"), person("noor-haddad"), person("ada-park")],
      counts: { "river-chen": 3, "priya-nair": 1, "noor-haddad": 0, "ada-park": 2 },
    });

    expect(await picked).toEqual({
      wanted: 2,
      picked: [
        { login: "noor-haddad", openRequests: 0 },
        { login: "priya-nair", openRequests: 1 },
      ],
    });
  });

  it("puts people whose count is unknown after everyone whose count is known", async () => {
    const { picked } = pick({
      ask: 1,
      candidates: [person("river-chen"), person("priya-nair")],
      counts: { "river-chen": null, "priya-nair": 5 },
    });

    expect(await picked).toEqual({ wanted: 1, picked: [{ login: "priya-nair", openRequests: 5 }] });
  });

  it("breaks a tie with whoever was asked least recently, people never asked first", async () => {
    const { picked } = pick({
      ask: 2,
      candidates: [person("river-chen"), person("priya-nair"), person("noor-haddad")],
      counts: { "river-chen": 1, "priya-nair": 1, "noor-haddad": 1 },
      lastAsked: { "river-chen": 500, "priya-nair": 100 },
    });

    expect((await picked).picked.map(({ login }) => login)).toEqual(["noor-haddad", "priya-nair"]);
  });

  it("counts members already requested, and members already going in the same request, toward the number", async () => {
    const { picked } = pick({
      ask: 3,
      candidates: [
        person("leo-martins", { requested: true }),
        person("noor-haddad"),
        person("maya-kowalski"),
        person("tomas-marin"),
      ],
      counts: { "maya-kowalski": 2, "tomas-marin": 1 },
      taken: ["Noor-Haddad"],
    });

    expect(await picked).toEqual({ wanted: 1, picked: [{ login: "tomas-marin", openRequests: 1 }] });
  });

  it("picks nobody and counts nothing when enough members are already requested", async () => {
    const { picked, count } = pick({
      ask: 1,
      candidates: [person("leo-martins", { requested: true }), person("noor-haddad")],
    });

    expect(await picked).toEqual({ wanted: 0, picked: [] });
    expect(count).not.toHaveBeenCalled();
  });

  it("leaves out the author, people GitHub will not take or does not offer, and anyone who already reviewed", async () => {
    const { picked } = pick({
      ask: 4,
      candidates: [
        person("ada-park"),
        person("river-chen", { reviewState: "changesRequested" }),
        person("tomas-marin", { available: false }),
        "renamed-person",
        person("noor-haddad"),
      ],
      author: "Ada-Park",
      counts: { "noor-haddad": 0 },
    });

    expect(await picked).toEqual({ wanted: 4, picked: [{ login: "noor-haddad", openRequests: 0 }] });
  });
});

describe("asksSome", () => {
  it("is true for an ask below the member count", () => {
    expect(asksSome({ id: "g", name: "G", members: ["river-chen", "priya-nair"], ask: 1 })).toBe(true);
  });

  it("treats an ask at or above the member count, or none, as asking everyone", () => {
    expect([
      asksSome({ id: "g", name: "G", members: ["river-chen", "priya-nair"], ask: 2 }),
      asksSome({ id: "g", name: "G", members: ["river-chen", "priya-nair"] }),
    ]).toEqual([false, false]);
  });
});
