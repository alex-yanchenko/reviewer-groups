import { beforeEach, describe, expect, it } from "vitest";
import { fakeBrowser } from "wxt/testing/fake-browser";
import { loadLastTab, saveLastTab } from "./lastTab";
import { LAST_TAB_KEY, lastTabItem } from "./storedItems";

beforeEach(() => {
  fakeBrowser.reset();
});

describe("the last tab used", () => {
  it("is kept on this computer and read back", async () => {
    await saveLastTab(lastTabItem, "people");

    expect([await loadLastTab(lastTabItem), await fakeBrowser.storage.local.get(null)]).toEqual([
      "people",
      { [LAST_TAB_KEY]: "people" },
    ]);
  });

  it("is Groups when nothing or something unreadable was kept", async () => {
    const unkept = await loadLastTab(lastTabItem);
    await fakeBrowser.storage.local.set({ [LAST_TAB_KEY]: "settings" });

    expect([unkept, await loadLastTab(lastTabItem)]).toEqual(["groups", "groups"]);
  });
});
