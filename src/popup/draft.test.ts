import { beforeEach, describe, expect, it } from "vitest";
import { fakeBrowser } from "wxt/testing/fake-browser";
import { EMPTY_DRAFT, loadDraft, saveDraft, type Draft } from "./draft";
import { DRAFT_KEY, draftItem } from "./storedItems";

beforeEach(() => {
  fakeBrowser.reset();
});

const storeDraft = (draft: unknown) => fakeBrowser.storage.session.set({ [DRAFT_KEY]: draft });

const editingPayments: Draft = {
  editing: {
    groupId: "payments",
    name: "Payments",
    members: ["priya-nair", "northwind/frontend"],
    ask: "1",
    repos: "northwind/storefront",
    fromTicks: false,
  },
};

describe("loadDraft", () => {
  it("returns the group being edited when the popup last closed", async () => {
    await storeDraft(editingPayments);

    expect(await loadDraft(draftItem)).toEqual(editingPayments);
  });

  it("starts with nothing being edited when nothing was saved", async () => {
    expect(await loadDraft(draftItem)).toEqual(EMPTY_DRAFT);
  });

  it("starts with nothing being edited when the saved draft is not readable, such as one from 1.1.0", async () => {
    await storeDraft({ selection: ["priya-nair"], editingGroupId: "payments" });

    expect(await loadDraft(draftItem)).toEqual(EMPTY_DRAFT);
  });
});

describe("saveDraft", () => {
  it("writes the draft under its key", async () => {
    await saveDraft(draftItem, editingPayments);

    expect(await fakeBrowser.storage.session.get(null)).toEqual({ [DRAFT_KEY]: editingPayments });
  });
});
