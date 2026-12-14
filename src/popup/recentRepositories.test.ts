import { beforeEach, describe, expect, it } from "vitest";
import { fakeBrowser } from "wxt/testing/fake-browser";
import { loadRecentRepositories, MOST_RECENT_KEPT, recordRepository } from "./recentRepositories";
import { RECENT_REPOSITORIES_KEY, recentRepositoriesItem } from "./storedItems";

beforeEach(() => {
  fakeBrowser.reset();
});

describe("the repositories the popup was opened on", () => {
  it("keeps the newest first on this computer, and moves a repeat to the front whatever its letter case", async () => {
    await recordRepository(recentRepositoriesItem, "northwind/storefront");
    await recordRepository(recentRepositoriesItem, "acme/billing");
    const afterRepeat = await recordRepository(recentRepositoriesItem, "Northwind/Storefront");

    expect([afterRepeat, await loadRecentRepositories(recentRepositoriesItem)]).toEqual([
      ["Northwind/Storefront", "acme/billing"],
      ["Northwind/Storefront", "acme/billing"],
    ]);
    expect(await fakeBrowser.storage.local.get(null)).toEqual({
      [RECENT_REPOSITORIES_KEY]: ["Northwind/Storefront", "acme/billing"],
    });
  });

  it("keeps only the last 20", async () => {
    for (let index = 1; index <= MOST_RECENT_KEPT + 3; index += 1) {
      await recordRepository(recentRepositoriesItem, `northwind/repo-${index}`);
    }

    const kept = await loadRecentRepositories(recentRepositoriesItem);

    expect([kept.length, kept[0], kept.at(-1)]).toEqual([20, "northwind/repo-23", "northwind/repo-4"]);
  });

  it("drops only the entries it cannot read, and keeps them out of the next record", async () => {
    await fakeBrowser.storage.local.set({
      [RECENT_REPOSITORIES_KEY]: ["northwind/storefront", "not a repository", "acme/billing"],
    });

    const loaded = await loadRecentRepositories(recentRepositoriesItem);
    const recorded = await recordRepository(recentRepositoriesItem, "acme/ledger");

    expect([loaded, recorded]).toEqual([
      ["northwind/storefront", "acme/billing"],
      ["acme/ledger", "northwind/storefront", "acme/billing"],
    ]);
  });

  it("reads as empty when nothing or something unreadable was kept", async () => {
    const unkept = await loadRecentRepositories(recentRepositoriesItem);
    await fakeBrowser.storage.local.set({ [RECENT_REPOSITORIES_KEY]: "northwind/storefront" });

    expect([unkept, await loadRecentRepositories(recentRepositoriesItem)]).toEqual([[], []]);
  });
});
