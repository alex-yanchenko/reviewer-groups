import { describe, expect, it, vi } from "vitest";
import type { Group } from "./group";
import {
  changesGroups,
  GROUP_KEY_PREFIX,
  GROUP_OPTIONS_KEY_PREFIX,
  GROUP_ORDER_KEY,
  LEGACY_GROUPS_KEY,
  loadGroups,
  saveGroups,
  syncedGroupStore,
  SyncQuotaError,
  type StorageArea,
} from "./storage";

const backend: Group = { id: "g1", name: "Backend", members: ["mona", "hubot"] };
const frontend: Group = { id: "g2", name: "Frontend", members: ["octocat"] };

const buildArea = (stored: Record<string, unknown>) => {
  const get = vi.fn<StorageArea["get"]>().mockResolvedValueOnce(stored);
  const set = vi.fn<StorageArea["set"]>().mockResolvedValueOnce(undefined);
  const remove = vi.fn<StorageArea["remove"]>().mockResolvedValueOnce(undefined);
  return { area: { get, set, remove } satisfies StorageArea, get, set, remove };
};

describe("loadGroups", () => {
  it("reads each group from its own key, in the saved order", async () => {
    const { area, get } = buildArea({
      [GROUP_ORDER_KEY]: ["g2", "g1"],
      [`${GROUP_KEY_PREFIX}g1`]: backend,
      [`${GROUP_KEY_PREFIX}g2`]: frontend,
    });

    expect(await loadGroups(area)).toEqual({
      groups: [frontend, backend],
      unreadable: 0,
      unreadableNames: [],
    });
    expect(get).toHaveBeenCalledWith(null);
  });

  it("skips a group it cannot read and counts it, keeping the rest", async () => {
    const { area } = buildArea({
      [GROUP_ORDER_KEY]: ["g1", "broken"],
      [`${GROUP_KEY_PREFIX}g1`]: backend,
      [`${GROUP_KEY_PREFIX}broken`]: { id: "broken", name: "Broken", members: [] },
    });

    expect(await loadGroups(area)).toEqual({
      groups: [backend],
      unreadable: 1,
      unreadableNames: ["Broken"],
    });
  });

  it("skips an id in the order whose group key does not exist without counting it as unreadable", async () => {
    const { area } = buildArea({
      [GROUP_ORDER_KEY]: ["g1", "deleted-elsewhere"],
      [`${GROUP_KEY_PREFIX}g1`]: backend,
    });

    expect(await loadGroups(area)).toEqual({ groups: [backend], unreadable: 0, unreadableNames: [] });
  });

  it("reads groups saved by the first version under a single key", async () => {
    const { area } = buildArea({ [LEGACY_GROUPS_KEY]: [backend, { id: "x", name: "", members: [] }] });

    expect(await loadGroups(area)).toEqual({
      groups: [backend],
      unreadable: 1,
      unreadableNames: ["group 2"],
    });
  });

  it("reads an empty store as no groups", async () => {
    const { area } = buildArea({});

    expect(await loadGroups(area)).toEqual({ groups: [], unreadable: 0, unreadableNames: [] });
  });

  it("adds each group's options from its own options key", async () => {
    const { area } = buildArea({
      [GROUP_ORDER_KEY]: ["g1", "g2"],
      [`${GROUP_KEY_PREFIX}g1`]: backend,
      [`${GROUP_OPTIONS_KEY_PREFIX}g1`]: { repos: ["acme/widgets"], ask: 1 },
      [`${GROUP_KEY_PREFIX}g2`]: frontend,
    });

    expect(await loadGroups(area)).toEqual({
      groups: [{ ...backend, repos: ["acme/widgets"], ask: 1 }, frontend],
      unreadable: 0,
      unreadableNames: [],
    });
  });

  it("keeps a group whose options cannot be read, leaving out only those options", async () => {
    const { area } = buildArea({
      [GROUP_ORDER_KEY]: ["g1"],
      [`${GROUP_KEY_PREFIX}g1`]: backend,
      [`${GROUP_OPTIONS_KEY_PREFIX}g1`]: { repos: "acme/widgets", ask: 0 },
    });

    expect(await loadGroups(area)).toEqual({ groups: [backend], unreadable: 0, unreadableNames: [] });
  });
});

describe("group options across releases", () => {
  const inMemoryArea = (initial: Record<string, unknown>) => {
    const store = { ...initial };
    const area: StorageArea = {
      get: () => Promise.resolve({ ...store }),
      set: (items) => {
        Object.assign(store, items);
        return Promise.resolve();
      },
      remove: (keys) => {
        for (const key of keys) Reflect.deleteProperty(store, key);
        return Promise.resolve();
      },
    };
    return { area, store };
  };

  const saveLikeTheFirstRelease = (store: Record<string, unknown>, groups: Group[]) => {
    const keptKeys = groups.map((group) => `${GROUP_KEY_PREFIX}${group.id}`);
    for (const key of Object.keys(store)) {
      if (key.startsWith(GROUP_KEY_PREFIX) && !keptKeys.includes(key)) Reflect.deleteProperty(store, key);
    }
    Reflect.deleteProperty(store, LEGACY_GROUPS_KEY);
    store[GROUP_ORDER_KEY] = groups.map((group) => group.id);
    for (const { id, name, members } of groups) store[`${GROUP_KEY_PREFIX}${id}`] = { id, name, members };
  };

  const laterVersionOptions = { repos: ["acme/*"], ask: 2, muted: true, schedule: { days: ["mon"] } };

  it("keeps a later version's options through a save by the first release and a save by this one", async () => {
    const { area, store } = inMemoryArea({
      [GROUP_ORDER_KEY]: ["g1"],
      [`${GROUP_KEY_PREFIX}g1`]: backend,
      [`${GROUP_OPTIONS_KEY_PREFIX}g1`]: laterVersionOptions,
    });

    saveLikeTheFirstRelease(store, [{ ...backend, name: "Backend team" }]);
    const { groups } = await loadGroups(area);
    await saveGroups(area, groups);

    expect(store[`${GROUP_OPTIONS_KEY_PREFIX}g1`]).toEqual(laterVersionOptions);
    expect(groups).toEqual([{ ...backend, name: "Backend team", repos: ["acme/*"], ask: 2 }]);
  });

  it("keeps an option value it cannot read untouched when the group is saved", async () => {
    const stored = { repos: ["acme/*"], ask: "every-other-day" };
    const { area, store } = inMemoryArea({
      [GROUP_ORDER_KEY]: ["g1"],
      [`${GROUP_KEY_PREFIX}g1`]: backend,
      [`${GROUP_OPTIONS_KEY_PREFIX}g1`]: stored,
    });

    const { groups } = await loadGroups(area);
    await saveGroups(
      area,
      groups.map((group) => ({ ...group, name: "Backend team" })),
    );

    expect(store[`${GROUP_OPTIONS_KEY_PREFIX}g1`]).toEqual(stored);
  });

  it("keeps a repo list's unreadable entries while its readable ones are unchanged", async () => {
    const stored = { repos: ["acme/*", { glob: "acme/**" }] };
    const { area, store } = inMemoryArea({
      [GROUP_ORDER_KEY]: ["g1"],
      [`${GROUP_KEY_PREFIX}g1`]: backend,
      [`${GROUP_OPTIONS_KEY_PREFIX}g1`]: stored,
    });

    const { groups } = await loadGroups(area);
    await saveGroups(area, groups);

    expect(store[`${GROUP_OPTIONS_KEY_PREFIX}g1`]).toEqual(stored);
  });

  it("still lets a person change and clear the options they can see", async () => {
    const { area, store } = inMemoryArea({
      [GROUP_ORDER_KEY]: ["g1"],
      [`${GROUP_KEY_PREFIX}g1`]: backend,
      [`${GROUP_OPTIONS_KEY_PREFIX}g1`]: laterVersionOptions,
    });

    await saveGroups(area, [{ ...backend, ask: 3 }]);

    expect(store[`${GROUP_OPTIONS_KEY_PREFIX}g1`]).toEqual({
      ask: 3,
      muted: true,
      schedule: { days: ["mon"] },
    });
  });
});

describe("changesGroups", () => {
  it("tells a change to a group, its options, the order or the old single key from any other change", () => {
    expect(
      [
        `${GROUP_KEY_PREFIX}g1`,
        `${GROUP_OPTIONS_KEY_PREFIX}g1`,
        GROUP_ORDER_KEY,
        LEGACY_GROUPS_KEY,
        "draft",
        "groupOrderBackup",
      ].map((key) => changesGroups([key])),
    ).toEqual([true, true, true, true, false, false]);
  });
});

describe("saveGroups", () => {
  it("writes the order and one key per group, then removes keys of deleted groups and the old single key", async () => {
    const { area, set, remove } = buildArea({
      [GROUP_ORDER_KEY]: ["g1", "gone"],
      [`${GROUP_KEY_PREFIX}g1`]: backend,
      [`${GROUP_KEY_PREFIX}gone`]: { id: "gone", name: "Gone", members: ["mona"] },
      [LEGACY_GROUPS_KEY]: [backend],
    });

    await saveGroups(area, [backend, frontend], ["gone"]);

    expect(set).toHaveBeenCalledTimes(1);
    expect(set).toHaveBeenCalledWith({
      [GROUP_ORDER_KEY]: ["g1", "g2"],
      [`${GROUP_KEY_PREFIX}g1`]: backend,
      [`${GROUP_KEY_PREFIX}g2`]: frontend,
    });
    expect(remove.mock.calls).toEqual([[[`${GROUP_KEY_PREFIX}gone`]], [[LEGACY_GROUPS_KEY]]]);
  });

  it("removes nothing when no key is left over", async () => {
    const { area, remove } = buildArea({ [GROUP_ORDER_KEY]: ["g1"], [`${GROUP_KEY_PREFIX}g1`]: backend });

    await saveGroups(area, [backend]);

    expect(remove).not.toHaveBeenCalled();
  });

  it("writes each group's options under their own key and the group without them", async () => {
    const { area, set } = buildArea({});

    await saveGroups(area, [{ ...backend, repos: ["acme/*"], ask: 2 }, frontend]);

    expect(set).toHaveBeenCalledWith({
      [GROUP_ORDER_KEY]: ["g1", "g2"],
      [`${GROUP_KEY_PREFIX}g1`]: backend,
      [`${GROUP_OPTIONS_KEY_PREFIX}g1`]: { repos: ["acme/*"], ask: 2 },
      [`${GROUP_KEY_PREFIX}g2`]: frontend,
    });
  });

  it("removes the options of a deleted group and of a group that no longer has any", async () => {
    const { area, remove } = buildArea({
      [GROUP_ORDER_KEY]: ["g1", "g2"],
      [`${GROUP_KEY_PREFIX}g1`]: backend,
      [`${GROUP_OPTIONS_KEY_PREFIX}g1`]: { ask: 1 },
      [`${GROUP_KEY_PREFIX}g2`]: frontend,
      [`${GROUP_OPTIONS_KEY_PREFIX}g2`]: { ask: 1 },
    });

    await saveGroups(area, [backend], ["g2"]);

    expect(remove.mock.calls).toEqual([
      [[`${GROUP_KEY_PREFIX}g2`, `${GROUP_OPTIONS_KEY_PREFIX}g2`]],
      [[`${GROUP_OPTIONS_KEY_PREFIX}g1`]],
    ]);
  });

  it("keeps a group another device saved after this one loaded, when reordering the groups it knows", async () => {
    const fromAnotherDevice: Group = { id: "remote", name: "Mobile", members: ["ada-park"] };
    const { area, set, remove } = buildArea({
      [GROUP_ORDER_KEY]: ["g1", "g2", "remote"],
      [`${GROUP_KEY_PREFIX}g1`]: backend,
      [`${GROUP_KEY_PREFIX}g2`]: frontend,
      [`${GROUP_KEY_PREFIX}remote`]: fromAnotherDevice,
      [`${GROUP_OPTIONS_KEY_PREFIX}remote`]: { ask: 1 },
    });

    await saveGroups(area, [frontend, backend]);

    expect(set).toHaveBeenCalledWith({
      [GROUP_ORDER_KEY]: ["g2", "g1", "remote"],
      [`${GROUP_KEY_PREFIX}g2`]: frontend,
      [`${GROUP_KEY_PREFIX}g1`]: backend,
    });
    expect(remove).not.toHaveBeenCalled();
  });

  it("deletes only the group deleted in this save, never one it did not load", async () => {
    const fromAnotherDevice: Group = { id: "remote", name: "Mobile", members: ["ada-park"] };
    const { area, set, remove } = buildArea({
      [GROUP_ORDER_KEY]: ["g1", "remote", "g2"],
      [`${GROUP_KEY_PREFIX}g1`]: backend,
      [`${GROUP_KEY_PREFIX}remote`]: fromAnotherDevice,
      [`${GROUP_KEY_PREFIX}g2`]: frontend,
    });

    await saveGroups(area, [{ ...backend, name: "Backend team" }], ["g2"]);

    expect(set).toHaveBeenCalledWith({
      [GROUP_ORDER_KEY]: ["g1", "remote"],
      [`${GROUP_KEY_PREFIX}g1`]: { ...backend, name: "Backend team" },
    });
    expect(remove).toHaveBeenCalledWith([`${GROUP_KEY_PREFIX}g2`]);
  });

  it("keeps a stored group it cannot read, with its options, instead of deleting it", async () => {
    const fromLaterVersion = { id: "later", name: "Later", members: [], everyoneInOrg: true };
    const { area, set, remove } = buildArea({
      [GROUP_ORDER_KEY]: ["later", "g1"],
      [`${GROUP_KEY_PREFIX}later`]: fromLaterVersion,
      [`${GROUP_OPTIONS_KEY_PREFIX}later`]: { ask: 1 },
      [`${GROUP_KEY_PREFIX}g1`]: backend,
    });

    await saveGroups(area, [backend, frontend]);

    expect(set).toHaveBeenCalledWith({
      [GROUP_ORDER_KEY]: ["g1", "g2", "later"],
      [`${GROUP_KEY_PREFIX}g1`]: backend,
      [`${GROUP_KEY_PREFIX}g2`]: frontend,
    });
    expect(remove).not.toHaveBeenCalled();
  });

  it("keeps an id in the order whose group key has not synced yet when nothing was loaded before", async () => {
    const { area, set } = buildArea({
      [GROUP_ORDER_KEY]: ["g1", "arriving"],
      [`${GROUP_KEY_PREFIX}g1`]: backend,
    });

    await saveGroups(area, [backend, frontend]);

    expect(set).toHaveBeenCalledWith({
      [GROUP_ORDER_KEY]: ["g1", "g2", "arriving"],
      [`${GROUP_KEY_PREFIX}g1`]: backend,
      [`${GROUP_KEY_PREFIX}g2`]: frontend,
    });
  });

  it("puts a stored group missing from the order back into it", async () => {
    const orphan: Group = { id: "orphan", name: "Mobile", members: ["ada-park"] };
    const { area, set } = buildArea({
      [GROUP_ORDER_KEY]: ["g1"],
      [`${GROUP_KEY_PREFIX}g1`]: backend,
      [`${GROUP_KEY_PREFIX}orphan`]: orphan,
    });

    await saveGroups(area, [backend]);

    expect(set).toHaveBeenCalledWith({
      [GROUP_ORDER_KEY]: ["g1", "orphan"],
      [`${GROUP_KEY_PREFIX}g1`]: backend,
    });
  });

  it("takes a deleted group out of every repository's order, and drops an order left empty", async () => {
    const { area, set, remove } = buildArea({
      [GROUP_ORDER_KEY]: ["g1", "g2"],
      [`${GROUP_KEY_PREFIX}g1`]: backend,
      [`${GROUP_KEY_PREFIX}g2`]: frontend,
      "repoOrder:northwind/storefront": ["g2", "g1"],
      "repoOrder:northwind/checkout": ["g2"],
      "repoOrder:northwind/docs": ["g1"],
    });

    await saveGroups(area, [backend], ["g2"]);

    expect(set).toHaveBeenCalledWith({
      [GROUP_ORDER_KEY]: ["g1"],
      [`${GROUP_KEY_PREFIX}g1`]: backend,
      "repoOrder:northwind/storefront": ["g1"],
    });
    expect(remove.mock.calls).toEqual([[[`${GROUP_KEY_PREFIX}g2`]], [["repoOrder:northwind/checkout"]]]);
  });
});

describe("loadGroups and groups missing from the order", () => {
  it("shows a stored group the order does not list, after the ordered groups", async () => {
    const orphan: Group = { id: "orphan", name: "Mobile", members: ["ada-park"] };
    const { area } = buildArea({
      [GROUP_ORDER_KEY]: ["g2", "g1"],
      [`${GROUP_KEY_PREFIX}orphan`]: orphan,
      [`${GROUP_KEY_PREFIX}g1`]: backend,
      [`${GROUP_KEY_PREFIX}g2`]: frontend,
    });

    expect(await loadGroups(area)).toEqual({
      groups: [frontend, backend, orphan],
      unreadable: 0,
      unreadableNames: [],
    });
  });
});

describe("syncedGroupStore", () => {
  const sharedArea = (initial: Record<string, unknown>) => {
    const stored: Record<string, unknown> = { ...initial };
    const area: StorageArea = {
      get: () => Promise.resolve({ ...stored }),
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

  const bothStored = () => ({
    [GROUP_ORDER_KEY]: ["g1", "g2"],
    [`${GROUP_KEY_PREFIX}g1`]: backend,
    [`${GROUP_KEY_PREFIX}g2`]: frontend,
  });

  it("writes only the order on a reorder, keeping another device's edit of a group made since the load", async () => {
    const { area, stored } = sharedArea(bothStored());
    const store = syncedGroupStore(area);
    const [loadedBackend, loadedFrontend] = (await store.load()).groups;
    const renamedElsewhere: Group = { ...frontend, name: "Frontend web" };
    stored[`${GROUP_KEY_PREFIX}g2`] = renamedElsewhere;

    await store.save([loadedFrontend, loadedBackend].filter((group) => group !== undefined));

    expect(stored).toEqual({
      [GROUP_ORDER_KEY]: ["g2", "g1"],
      [`${GROUP_KEY_PREFIX}g1`]: backend,
      [`${GROUP_KEY_PREFIX}g2`]: renamedElsewhere,
    });
  });

  it("writes the group an edit changed and leaves the others as stored", async () => {
    const { area, stored } = sharedArea(bothStored());
    const store = syncedGroupStore(area);
    const [, loadedFrontend] = (await store.load()).groups;
    const renamedElsewhere: Group = { ...frontend, name: "Frontend web" };
    stored[`${GROUP_KEY_PREFIX}g2`] = renamedElsewhere;
    const renamedHere: Group = { ...backend, name: "Backend team" };

    await store.save([renamedHere, loadedFrontend].filter((group) => group !== undefined));

    expect(stored).toEqual({
      [GROUP_ORDER_KEY]: ["g1", "g2"],
      [`${GROUP_KEY_PREFIX}g1`]: renamedHere,
      [`${GROUP_KEY_PREFIX}g2`]: renamedElsewhere,
    });
  });

  it("never brings back a group another device deleted since the load", async () => {
    const { area, stored } = sharedArea(bothStored());
    const store = syncedGroupStore(area);
    const [loadedBackend, loadedFrontend] = (await store.load()).groups;
    stored[GROUP_ORDER_KEY] = ["g1"];
    Reflect.deleteProperty(stored, `${GROUP_KEY_PREFIX}g2`);

    await store.save([loadedFrontend, loadedBackend].filter((group) => group !== undefined));

    expect(stored).toEqual({
      [GROUP_ORDER_KEY]: ["g1"],
      [`${GROUP_KEY_PREFIX}g1`]: backend,
    });
  });

  it("writes every group the first time it saves groups read from the first version's single key", async () => {
    const { area, stored } = sharedArea({ [LEGACY_GROUPS_KEY]: [backend, frontend] });
    const store = syncedGroupStore(area);
    const { groups } = await store.load();

    await store.save(groups);

    expect(stored).toEqual({
      [GROUP_ORDER_KEY]: ["g1", "g2"],
      [`${GROUP_KEY_PREFIX}g1`]: backend,
      [`${GROUP_KEY_PREFIX}g2`]: frontend,
    });
  });

  it("drops an order id that had no group key when it loaded and still has none", async () => {
    const { area, stored } = sharedArea({
      [GROUP_ORDER_KEY]: ["g1", "deleted-elsewhere"],
      [`${GROUP_KEY_PREFIX}g1`]: backend,
    });
    const store = syncedGroupStore(area);
    const { groups } = await store.load();

    await store.save([...groups, frontend]);

    expect(stored).toEqual({
      [GROUP_ORDER_KEY]: ["g1", "g2"],
      [`${GROUP_KEY_PREFIX}g1`]: backend,
      [`${GROUP_KEY_PREFIX}g2`]: frontend,
    });
  });

  it("keeps an order id that had no group key when it loaded, once the key has arrived", async () => {
    const arriving: Group = { id: "arriving", name: "Mobile", members: ["ada-park"] };
    const { area, stored } = sharedArea({
      [GROUP_ORDER_KEY]: ["g1", "arriving"],
      [`${GROUP_KEY_PREFIX}g1`]: backend,
    });
    const store = syncedGroupStore(area);
    const { groups } = await store.load();
    stored[`${GROUP_KEY_PREFIX}arriving`] = arriving;

    await store.save(groups);

    expect(stored).toEqual({
      [GROUP_ORDER_KEY]: ["g1", "arriving"],
      [`${GROUP_KEY_PREFIX}g1`]: backend,
      [`${GROUP_KEY_PREFIX}arriving`]: arriving,
    });
  });

  it("keeps an order id whose key was present at the load and is missing now, for one more cycle", async () => {
    const { area, stored } = sharedArea(bothStored());
    const store = syncedGroupStore(area);
    const { groups } = await store.load();
    Reflect.deleteProperty(stored, `${GROUP_KEY_PREFIX}g2`);

    await store.save([...groups].reverse());

    expect(stored).toEqual({
      [GROUP_ORDER_KEY]: ["g2", "g1"],
      [`${GROUP_KEY_PREFIX}g1`]: backend,
    });
  });

  it("removes a deleted group's keys before it writes the order, so a failed remove leaves the order untouched", async () => {
    const stored: Record<string, unknown> = bothStored();
    const area: StorageArea = {
      get: () => Promise.resolve({ ...stored }),
      set: (items) => {
        Object.assign(stored, items);
        return Promise.resolve();
      },
      remove: () => Promise.reject(new Error("remove failed")),
    };
    const store = syncedGroupStore(area);
    const { groups } = await store.load();

    await expect(
      store.save(
        groups.filter((group) => group.id !== "g2"),
        ["g2"],
      ),
    ).rejects.toThrow("remove failed");

    expect(stored).toEqual(bothStored());
  });

  it("leaves no orphan group when the order write fails after a delete removed its keys", async () => {
    const stored: Record<string, unknown> = bothStored();
    const area: StorageArea = {
      get: () => Promise.resolve({ ...stored }),
      set: () => Promise.reject(new Error("set failed")),
      remove: (keys) => {
        for (const key of keys) Reflect.deleteProperty(stored, key);
        return Promise.resolve();
      },
    };
    const store = syncedGroupStore(area);
    const { groups } = await store.load();

    await expect(
      store.save(
        groups.filter((group) => group.id !== "g2"),
        ["g2"],
      ),
    ).rejects.toThrow("set failed");

    expect(await loadGroups(area)).toEqual({ groups: [backend], unreadable: 0, unreadableNames: [] });
  });
});

describe("saveGroups quota", () => {
  it("refuses a save over Chrome's sync quota before writing anything", async () => {
    const crowd = Array.from({ length: 60 }, (_, index) => ({
      id: `g${index}`,
      name: `Group ${index}`,
      members: Array.from({ length: 100 }, (_, member) => `member-number-${index}-${member}`),
    }));
    const { area, set, remove } = buildArea({});

    await expect(saveGroups(area, crowd)).rejects.toThrow(SyncQuotaError);
    expect(set).not.toHaveBeenCalled();
    expect(remove).not.toHaveBeenCalled();
  });

  it("refuses a group too large for one sync item before writing anything", async () => {
    const huge = {
      id: "g1",
      name: "Everyone",
      members: Array.from({ length: 500 }, (_, member) => `member-number-${member}`),
    };
    const { area, set } = buildArea({});

    await expect(saveGroups(area, [huge])).rejects.toThrow(
      'The group "Everyone" is too large for one Chrome sync item.',
    );
    expect(set).not.toHaveBeenCalled();
  });

  it("counts what is already stored toward the sync quota", async () => {
    const { area, set } = buildArea({ unrelated: "x".repeat(102_350) });

    await expect(saveGroups(area, [backend])).rejects.toThrow(SyncQuotaError);
    expect(set).not.toHaveBeenCalled();
  });

  it("passes on a write Chrome refuses, such as one over the sync quota", async () => {
    const { area, set } = buildArea({});
    set.mockReset().mockRejectedValueOnce(new Error("QUOTA_BYTES_PER_ITEM quota exceeded"));

    await expect(saveGroups(area, [backend])).rejects.toThrow("QUOTA_BYTES_PER_ITEM quota exceeded");
  });
});
