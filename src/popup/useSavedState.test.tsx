import { act, renderHook } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import type { Group } from "../groups/group";
import {
  GROUP_KEY_PREFIX,
  GROUP_ORDER_KEY,
  loadGroups,
  saveGroups,
  syncedGroupStore,
  type StorageArea,
} from "../groups/storage";
import { EMPTY_DIRECTORY } from "./directory";
import { EMPTY_DRAFT } from "./draft";
import { useSavedState, type DirectoryStore, type DraftStore, type WatchedGroupStore } from "./useSavedState";

const payments: Group = { id: "g1", name: "Payments", members: ["priya-nair", "sam-okafor"] };
const frontend: Group = { id: "g2", name: "Frontend", members: ["river-chen"] };
const mobile: Group = { id: "remote", name: "Mobile", members: ["ada-park"] };

const drafts: DraftStore = { load: () => Promise.resolve(EMPTY_DRAFT), save: () => Promise.resolve() };
const directoryStore: DirectoryStore = {
  load: () => Promise.resolve(EMPTY_DIRECTORY),
  save: () => Promise.resolve(),
};

const memoryArea = (initial: Record<string, unknown>) => {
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

const storedGroups = (groups: Group[]) => ({
  [GROUP_ORDER_KEY]: groups.map((group) => group.id),
  ...Object.fromEntries(groups.map((group) => [`${GROUP_KEY_PREFIX}${group.id}`, group])),
});

const watching = () => {
  const listeners = new Set<() => void>();
  return {
    watch: (listener: () => void) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    announce: () => listeners.forEach((listener) => listener()),
  };
};

const renderSavedState = (store: WatchedGroupStore) =>
  renderHook(() => useSavedState({ store, drafts, directoryStore }));

const deferred = () => {
  let resolve: () => void = () => undefined;
  const promise = new Promise<void>((done) => {
    resolve = done;
  });
  return { promise, resolve };
};

describe("useSavedState saving groups", () => {
  it("keeps a group created on another device after this popup loaded, through an edit and a reorder here", async () => {
    const { area, stored } = memoryArea(storedGroups([payments, frontend]));
    const store: WatchedGroupStore = {
      load: () => loadGroups(area),
      save: (groups, deleted) => saveGroups(area, groups, deleted),
      watch: () => () => undefined,
    };
    const { result } = renderSavedState(store);
    await vi.waitFor(() => expect(result.current.groups).toEqual([payments, frontend]));
    Object.assign(stored, storedGroups([payments, frontend, mobile]));

    act(() =>
      result.current.changeGroups((groups) => groups.map((group) => ({ ...group, name: `${group.name}!` }))),
    );
    act(() => result.current.changeGroups((groups) => [...groups].reverse()));

    await vi.waitFor(async () =>
      expect(await loadGroups(area)).toEqual({
        groups: [{ ...frontend, name: "Frontend!" }, { ...payments, name: "Payments!" }, mobile],
        unreadable: 0,
        unreadableNames: [],
      }),
    );
  });

  it("keeps another device's edit and delete made while a reorder here waited to be saved", async () => {
    const { area, stored } = memoryArea(storedGroups([payments, frontend, mobile]));
    const { watch, announce } = watching();
    const store: WatchedGroupStore = { ...syncedGroupStore(area), watch };
    const { result } = renderSavedState(store);
    await vi.waitFor(() => expect(result.current.groups).toEqual([payments, frontend, mobile]));
    const renamedElsewhere: Group = { ...payments, name: "Payments core" };
    Object.assign(stored, {
      [GROUP_ORDER_KEY]: ["g1", "g2"],
      [`${GROUP_KEY_PREFIX}g1`]: renamedElsewhere,
    });
    Reflect.deleteProperty(stored, `${GROUP_KEY_PREFIX}remote`);

    act(() => result.current.changeGroups((groups) => [...groups].reverse()));
    act(() => announce());

    await vi.waitFor(() =>
      expect(stored).toEqual({
        [GROUP_ORDER_KEY]: ["g2", "g1"],
        [`${GROUP_KEY_PREFIX}g1`]: renamedElsewhere,
        [`${GROUP_KEY_PREFIX}g2`]: frontend,
      }),
    );
    await vi.waitFor(() => expect(result.current.groups).toEqual([frontend, renamedElsewhere]));
  });

  it("names only the group deleted in this action as deleted", async () => {
    const save = vi.fn<WatchedGroupStore["save"]>().mockResolvedValue(undefined);
    const { result } = renderSavedState({
      load: () => Promise.resolve({ groups: [payments, frontend], unreadable: 0, unreadableNames: [] }),
      save,
      watch: () => () => undefined,
    });
    await vi.waitFor(() => expect(result.current.groups).toEqual([payments, frontend]));

    act(() => result.current.changeGroups((groups) => groups.filter((group) => group.id !== "g2"), ["g2"]));

    await vi.waitFor(() => expect(save).toHaveBeenCalledWith([payments], ["g2"]));
  });

  it("starts a save only after the one before it finished, and builds each on the last change", async () => {
    const first = deferred();
    const save = vi
      .fn<WatchedGroupStore["save"]>()
      .mockReturnValueOnce(first.promise)
      .mockResolvedValue(undefined);
    const { result } = renderSavedState({
      load: () => Promise.resolve({ groups: [payments, frontend], unreadable: 0, unreadableNames: [] }),
      save,
      watch: () => () => undefined,
    });
    await vi.waitFor(() => expect(result.current.groups).toEqual([payments, frontend]));

    act(() => result.current.changeGroups((groups) => [...groups].reverse()));
    act(() => result.current.changeGroups((groups) => groups.filter((group) => group.id !== "g1"), ["g1"]));
    await vi.waitFor(() => expect(save).toHaveBeenCalledTimes(1));
    await new Promise((settle) => setTimeout(settle, 20));

    expect(save).toHaveBeenCalledTimes(1);
    first.resolve();
    await vi.waitFor(() => expect(save).toHaveBeenCalledTimes(2));
    expect(save.mock.calls).toEqual([
      [[frontend, payments], []],
      [[frontend], ["g1"]],
    ]);
    expect(result.current.groups).toEqual([frontend]);
  });

  it("shows the stored groups again and says why when a save fails", async () => {
    const load = vi
      .fn<WatchedGroupStore["load"]>()
      .mockResolvedValue({ groups: [payments, frontend], unreadable: 0, unreadableNames: [] });
    const { result } = renderSavedState({
      load,
      save: () => Promise.reject(new Error("QUOTA_BYTES quota exceeded")),
      watch: () => () => undefined,
    });
    await vi.waitFor(() => expect(result.current.groups).toEqual([payments, frontend]));

    act(() => result.current.changeGroups(() => [frontend]));

    await vi.waitFor(() =>
      expect(result.current.notice).toBe("Groups could not be saved: QUOTA_BYTES quota exceeded"),
    );
    expect(result.current.groups).toEqual([payments, frontend]);
  });

  it("reloads the groups when another device changes them", async () => {
    const { watch, announce } = watching();
    const load = vi
      .fn<WatchedGroupStore["load"]>()
      .mockResolvedValueOnce({ groups: [payments], unreadable: 0, unreadableNames: [] })
      .mockResolvedValue({ groups: [payments, mobile], unreadable: 0, unreadableNames: [] });
    const { result } = renderSavedState({ load, save: () => Promise.resolve(), watch });
    await vi.waitFor(() => expect(result.current.groups).toEqual([payments]));

    act(() => announce());

    await vi.waitFor(() => expect(result.current.groups).toEqual([payments, mobile]));
  });
});
