import { describe, expect, it } from "vitest";
import type { StorageArea } from "../groups/storage";
import { NO_TICKS, pullRequestMemory } from "./pullRequestMemory";

const memoryArea = (initial: Record<string, unknown> = {}) => {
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

describe("pullRequestMemory ticks", () => {
  it("gives back the ticks kept for the same pull request, whatever its letter case", async () => {
    const { area, stored } = memoryArea();
    const memory = pullRequestMemory(area);

    await memory.saveTicks("Northwind/Storefront#482", {
      groups: ["payments"],
      people: ["ada-park"],
      seeded: true,
    });

    expect(await memory.loadTicks("northwind/storefront#482")).toEqual({
      groups: ["payments"],
      people: ["ada-park"],
      seeded: true,
    });
    expect(Object.keys(stored)).toEqual(["ticks:northwind/storefront#482"]);
  });

  it("never gives back ticks kept for another pull request", async () => {
    const memory = pullRequestMemory(memoryArea().area);

    await memory.saveTicks("northwind/storefront#482", { groups: ["payments"], people: [], seeded: false });

    expect(await memory.loadTicks("northwind/storefront#483")).toEqual(NO_TICKS);
  });

  it("reads ticks it cannot understand as none", async () => {
    const memory = pullRequestMemory(
      memoryArea({ "ticks:northwind/storefront#482": { groups: "payments" } }).area,
    );

    expect(await memory.loadTicks("northwind/storefront#482")).toEqual(NO_TICKS);
  });
});

describe("pullRequestMemory outcome", () => {
  it("keeps the last outcome of a pull request, with the people Remove would take off and when each was last asked", async () => {
    const memory = pullRequestMemory(memoryArea().area);
    const kept = {
      message: {
        headline: "Requested maya-kowalski from Payments",
        details: "",
        tone: "done" as const,
        removable: ["maya-kowalski"],
      },
      askedBefore: { "maya-kowalski": 1_700_000_000_000 },
      sending: null,
    };

    await memory.saveOutcome("northwind/storefront#482", kept);

    expect([
      await memory.loadOutcome("Northwind/Storefront#482"),
      await memory.loadOutcome("northwind/storefront#483"),
    ]).toEqual([kept, null]);
  });

  it("keeps a request still being sent, with what to show once the page says how it went", async () => {
    const memory = pullRequestMemory(memoryArea().area);
    const kept = {
      message: {
        headline: "The popup closed while requesting from Platform",
        details: "Check the Reviewers box on the pull request for what was sent.",
        tone: "running" as const,
        removable: [],
      },
      askedBefore: {},
      sending: {
        label: "Platform",
        members: ["noor-haddad"],
        picks: [{ groupName: "Platform", wanted: 1, picked: [{ login: "noor-haddad", openRequests: null }] }],
        sentAt: 1_700_000_000_000,
      },
    };

    await memory.saveOutcome("northwind/storefront#482", kept);

    expect(await memory.loadOutcome("northwind/storefront#482")).toEqual(kept);
  });

  it("asks the page for its last request only through the reader it was given", async () => {
    const lastRequest = { members: ["noor-haddad"], receivedAt: 1, reply: null };
    const withPage = pullRequestMemory(memoryArea().area, () => Promise.resolve(lastRequest));
    const withoutPage = pullRequestMemory(memoryArea().area);

    expect([
      await withPage.readLastRequest("northwind/storefront#482"),
      await withoutPage.readLastRequest("northwind/storefront#482"),
    ]).toEqual([lastRequest, null]);
  });

  it("forgets the outcome when it is dismissed", async () => {
    const { area, stored } = memoryArea();
    const memory = pullRequestMemory(area);
    await memory.saveOutcome("northwind/storefront#482", {
      message: { headline: "Removed maya-kowalski", details: "", tone: "done", removable: [] },
      askedBefore: {},
      sending: null,
    });

    await memory.saveOutcome("northwind/storefront#482", null);

    expect([await memory.loadOutcome("northwind/storefront#482"), stored]).toEqual([null, {}]);
  });
});
