import { describe, expect, it, vi } from "vitest";
import { loadRepoOrder, orderLinkedGroups, RepoOrderTooLargeError, saveRepoOrder } from "./repoOrder";
import { SyncQuotaError, type StorageArea } from "./storage";

const buildArea = (stored: Record<string, unknown>) => {
  const get = vi.fn<StorageArea["get"]>().mockResolvedValue(stored);
  const set = vi.fn<StorageArea["set"]>().mockResolvedValue(undefined);
  const remove = vi.fn<StorageArea["remove"]>().mockResolvedValue(undefined);
  return { area: { get, set, remove } satisfies StorageArea, get, set, remove };
};

describe("loadRepoOrder", () => {
  it("reads the order kept for a repository under its lowercased name", async () => {
    const { area } = buildArea({ "repoOrder:northwind/storefront": ["web", "platform"] });

    expect(await loadRepoOrder(area, "Northwind/Storefront")).toEqual(["web", "platform"]);
  });

  it("reads a missing or unreadable order as none", async () => {
    const { area } = buildArea({ "repoOrder:northwind/docs": "web" });

    expect([
      await loadRepoOrder(area, "northwind/docs"),
      await loadRepoOrder(area, "northwind/storefront"),
    ]).toEqual([[], []]);
  });
});

describe("saveRepoOrder", () => {
  it("writes the ids under the repository's lowercased name", async () => {
    const { area, set, remove } = buildArea({});

    await saveRepoOrder(area, "Northwind/Storefront", ["web", "platform"]);

    expect(set).toHaveBeenCalledWith({ "repoOrder:northwind/storefront": ["web", "platform"] });
    expect(remove).not.toHaveBeenCalled();
  });

  it("removes the key when the order is empty", async () => {
    const { area, set, remove } = buildArea({ "repoOrder:northwind/storefront": ["web"] });

    await saveRepoOrder(area, "northwind/storefront", []);

    expect(remove).toHaveBeenCalledWith(["repoOrder:northwind/storefront"]);
    expect(set).not.toHaveBeenCalled();
  });

  it("refuses an order that would take Chrome's sync storage over its quota, before writing", async () => {
    const { area, set } = buildArea({ unrelated: "x".repeat(102_390) });

    await expect(saveRepoOrder(area, "northwind/storefront", ["web"])).rejects.toThrow(SyncQuotaError);
    expect(set).not.toHaveBeenCalled();
  });

  it("refuses an order too large for one sync item, before writing", async () => {
    const { area, set } = buildArea({});
    const ids = Array.from(
      { length: 300 },
      (_, index) => `00000000-0000-4000-8000-${String(index).padStart(12, "0")}`,
    );

    await expect(saveRepoOrder(area, "northwind/storefront", ids)).rejects.toThrow(
      new RepoOrderTooLargeError("northwind/storefront"),
    );
    expect(new RepoOrderTooLargeError("northwind/storefront").message).toBe(
      "The order of the groups for northwind/storefront is too large for one Chrome sync item.",
    );
    expect(set).not.toHaveBeenCalled();
  });
});

describe("orderLinkedGroups", () => {
  const platform = { id: "platform" };
  const web = { id: "web" };
  const frontend = { id: "frontend" };

  it("puts the linked groups in the stored order, drops unknown ids and adds the rest in their All groups order", () => {
    expect(orderLinkedGroups([platform, web, frontend], ["frontend", "deleted", "platform"])).toEqual([
      frontend,
      platform,
      web,
    ]);
  });
});
