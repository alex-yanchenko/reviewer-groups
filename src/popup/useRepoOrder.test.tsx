import { act, renderHook } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { useRepoOrder, type RepoOrderStore } from "./useRepoOrder";

const REPOSITORY = "northwind/storefront";

const storeLoading = () => {
  let finishLoading: (ids: string[]) => void = () => undefined;
  const store = {
    load: vi.fn<RepoOrderStore["load"]>(
      () =>
        new Promise<string[]>((resolve) => {
          finishLoading = resolve;
        }),
    ),
    save: vi.fn<RepoOrderStore["save"]>().mockResolvedValue(undefined),
    watch: () => () => undefined,
  } satisfies RepoOrderStore;
  return {
    store,
    finishLoading: async (ids: string[]) => {
      finishLoading(ids);
      await Promise.resolve();
    },
  };
};

describe("useRepoOrder before the stored order has loaded", () => {
  it("ignores a reorder, so it never saves an order built without the stored one", async () => {
    const { store, finishLoading } = storeLoading();
    const { result } = renderHook(() => useRepoOrder(store, REPOSITORY));

    act(() => result.current.saveOrder(["web"]));
    await act(() => finishLoading(["platform", "web"]));

    expect(store.save).not.toHaveBeenCalled();
    expect(result.current.ids).toEqual(["platform", "web"]);
  });

  it("saves a reorder once the stored order has loaded", async () => {
    const { store, finishLoading } = storeLoading();
    const { result } = renderHook(() => useRepoOrder(store, REPOSITORY));
    await act(() => finishLoading(["platform", "web"]));

    act(() => result.current.saveOrder(["web", "platform"]));

    await vi.waitFor(() => expect(store.save.mock.calls).toEqual([[REPOSITORY, ["web", "platform"]]]));
    expect(result.current.ids).toEqual(["web", "platform"]);
  });
});
