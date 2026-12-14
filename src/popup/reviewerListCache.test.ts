import { QueryClient } from "@tanstack/react-query";
import { describe, expect, it } from "vitest";
import type { StorageArea } from "../groups/storage";
import { REVIEWER_LIST, reviewerListCache } from "./reviewerListCache";

const HOUR_MS = 60 * 60 * 1000;

const unusedArea: StorageArea = {
  get: () => Promise.resolve({}),
  set: () => Promise.resolve(),
  remove: () => Promise.resolve(),
};

const keptPullRequests = (listings: { pullRequest: string; search: string; ageMs: number }[]): string[] => {
  const client = new QueryClient();
  const shouldKeep = reviewerListCache(unusedArea, "1.2.0").dehydrateOptions?.shouldDehydrateQuery;
  for (const { pullRequest, search, ageMs } of listings) {
    client.setQueryData(
      [REVIEWER_LIST, pullRequest, search],
      { candidates: [] },
      { updatedAt: Date.now() - ageMs },
    );
  }
  return client
    .getQueryCache()
    .getAll()
    .filter((query) => shouldKeep?.(query) ?? false)
    .map((query) => `${String(query.queryKey[1])} ${String(query.queryKey[2])}`);
};

describe("reviewerListCache", () => {
  it("keeps each pull request's own list read in the last 4 hours, and drops older ones and typed searches", () => {
    expect(
      keptPullRequests([
        { pullRequest: "northwind/storefront#482", search: "", ageMs: HOUR_MS },
        { pullRequest: "northwind/storefront#482", search: "riv", ageMs: HOUR_MS },
        { pullRequest: "acme/billing#12", search: "", ageMs: 5 * HOUR_MS },
        { pullRequest: "acme/ledger#7", search: "", ageMs: 0 },
      ]),
    ).toEqual(["northwind/storefront#482 ", "acme/ledger#7 "]);
  });
});
