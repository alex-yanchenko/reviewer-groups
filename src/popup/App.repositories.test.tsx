import { cleanup, fireEvent, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { Group } from "../groups/group";
import { chooseFromMenu, docs, openMenu, payments, renderApp, type RenderOptions } from "./testing/renderApp";

afterEach(cleanup);

const billing: Group = { ...docs, id: "billing", name: "Billing", repos: ["acme/billing", "acme/*"] };
const shownOnLedger: Group = { ...payments, repos: ["acme/ledger"] };

const openEditor = async (groupName: string) => {
  await openMenu(groupName);
  chooseFromMenu("Edit");
  await screen.findByRole("heading", { name: "Edit group" });
};

const combobox = () => screen.getByRole<HTMLInputElement>("combobox", { name: "Show first on" });

const patterns = () =>
  within(screen.getByRole("list", { name: "Repositories" }))
    .queryAllByRole("listitem")
    .map((chip) => chip.getAttribute("aria-label"));

const suggestions = () => screen.queryAllByRole("option").map((option) => option.textContent);

const editorOpenedWith = async (options: RenderOptions = {}) => {
  const rendered = renderApp({ groups: [shownOnLedger, billing], ...options });
  await openEditor("Payments");
  fireEvent.click(screen.getByText("More options"));
  return rendered;
};

describe("the repository field in a group's editor", () => {
  it("shows the patterns already added as chips", async () => {
    await editorOpenedWith();

    expect(patterns()).toEqual(["acme/ledger"]);
  });

  it("offers this repository, its owner wildcard, recent repositories, then other groups' patterns while focused", async () => {
    await editorOpenedWith({ recentRepositories: ["northwind/search", "northwind/storefront"] });

    fireEvent.focus(combobox());

    expect([combobox().getAttribute("aria-expanded"), suggestions()]).toEqual([
      "true",
      ["northwind/storefront", "northwind/*", "northwind/search", "acme/billing", "acme/*"],
    ]);
  });

  it("closes the list on Escape without leaving the editor, reopens it on typing, and closes it on blur", async () => {
    await editorOpenedWith();
    fireEvent.focus(combobox());

    fireEvent.keyDown(combobox(), { key: "Escape" });
    const afterEscape = suggestions();
    const stillEditing = screen.queryByRole("heading", { name: "Edit group" }) !== null;
    fireEvent.change(combobox(), { target: { value: "acme" } });
    const afterTyping = suggestions();
    fireEvent.blur(combobox());

    expect([afterEscape, stillEditing, afterTyping, suggestions()]).toEqual([
      [],
      true,
      ["acme/billing", "acme/*"],
      [],
    ]);
  });

  it("filters by what is typed and leaves out chips already added", async () => {
    await editorOpenedWith({ recentRepositories: ["acme/ledger", "acme/payouts"] });

    fireEvent.change(combobox(), { target: { value: "LEDG" } });
    const noneLeft = suggestions();
    fireEvent.change(combobox(), { target: { value: "acme/p" } });

    expect([noneLeft, suggestions()]).toEqual([[], ["acme/payouts"]]);
  });

  it("shows at most 6 suggestions", async () => {
    await editorOpenedWith({
      recentRepositories: Array.from({ length: 12 }, (_, index) => `northwind/repo-${index}`),
    });

    fireEvent.focus(combobox());

    expect(suggestions().length).toBe(6);
  });

  it("adds the highlighted suggestion on Enter, the arrow keys moving the highlight, and keeps the draft a string", async () => {
    const { saveDraft } = await editorOpenedWith();
    fireEvent.focus(combobox());

    fireEvent.keyDown(combobox(), { key: "ArrowDown" });
    fireEvent.keyDown(combobox(), { key: "ArrowDown" });
    fireEvent.keyDown(combobox(), { key: "ArrowUp" });
    const highlighted = screen
      .getAllByRole("option")
      .filter((option) => option.getAttribute("aria-selected") === "true");
    const announced = combobox().getAttribute("aria-activedescendant");
    fireEvent.keyDown(combobox(), { key: "Enter" });

    expect([highlighted.map((option) => option.textContent), announced === highlighted[0]?.id]).toEqual([
      ["northwind/storefront"],
      true,
    ]);
    expect(patterns()).toEqual(["acme/ledger", "northwind/storefront"]);
    await vi.waitFor(() =>
      expect(saveDraft).toHaveBeenLastCalledWith({
        editing: {
          groupId: "payments",
          name: "Payments",
          members: ["priya-nair", "sam-okafor", "maya-kowalski"],
          ask: "",
          repos: "acme/ledger, northwind/storefront",
          fromTicks: false,
        },
      }),
    );
  });

  it("adds a suggestion when it is clicked and empties the field", async () => {
    await editorOpenedWith();
    fireEvent.change(combobox(), { target: { value: "acme/" } });

    fireEvent.click(screen.getByRole("option", { name: "acme/*" }));

    expect([patterns(), combobox().value]).toEqual([["acme/ledger", "acme/*"], ""]);
  });

  it("keeps the input focused when a suggestion is pressed, so the click lands before the list closes", async () => {
    await editorOpenedWith();
    fireEvent.focus(combobox());

    const notPrevented = fireEvent.mouseDown(screen.getByRole("option", { name: "acme/billing" }));

    expect(notPrevented).toBe(false);
  });

  it("saves a pattern typed without Enter when Save is clicked", async () => {
    const { save } = await editorOpenedWith();
    fireEvent.focus(combobox());
    fireEvent.change(combobox(), { target: { value: "northwind/warehouse" } });

    fireEvent.blur(combobox());
    fireEvent.click(screen.getByRole("button", { name: "Save" }));

    await vi.waitFor(() =>
      expect(save).toHaveBeenCalledWith(
        [{ ...shownOnLedger, repos: ["acme/ledger", "northwind/warehouse"] }, billing],
        [],
      ),
    );
  });

  it("keeps typed text that is not a pattern as a chip when the field loses focus, so Save names it", async () => {
    const { save } = await editorOpenedWith();
    fireEvent.change(combobox(), { target: { value: "storefront" } });

    fireEvent.blur(combobox());
    fireEvent.click(screen.getByRole("button", { name: "Save" }));

    expect([patterns(), save.mock.calls]).toEqual([["acme/ledger", "storefront"], []]);
  });

  it("adds typed text that is a valid pattern on Enter when nothing is highlighted, once", async () => {
    await editorOpenedWith();

    fireEvent.change(combobox(), { target: { value: "northwind/ware" } });
    fireEvent.keyDown(combobox(), { key: "Enter" });
    fireEvent.change(combobox(), { target: { value: "NORTHWIND/ware" } });
    fireEvent.keyDown(combobox(), { key: "Enter" });

    expect(patterns()).toEqual(["acme/ledger", "northwind/ware"]);
  });

  it("keeps typed text that is not owner/repo or owner/* and says so", async () => {
    await editorOpenedWith();

    fireEvent.change(combobox(), { target: { value: "storefront" } });
    fireEvent.keyDown(combobox(), { key: "Enter" });

    expect([
      patterns(),
      combobox().value,
      screen.getByText("Not an owner/repo or owner/* pattern.").textContent,
    ]).toEqual([["acme/ledger"], "storefront", "Not an owner/repo or owner/* pattern."]);
  });

  it("removes the last chip on Backspace in an empty field, and any chip with its button", async () => {
    await editorOpenedWith({ groups: [{ ...payments, repos: ["acme/ledger", "acme/billing", "acme/*"] }] });

    fireEvent.keyDown(combobox(), { key: "Backspace" });
    const afterBackspace = patterns();
    fireEvent.click(screen.getByRole("button", { name: "Remove acme/ledger" }));
    fireEvent.change(combobox(), { target: { value: "x" } });
    fireEvent.keyDown(combobox(), { key: "Backspace" });

    expect([afterBackspace, patterns()]).toEqual([["acme/ledger", "acme/billing"], ["acme/billing"]]);
  });

  it("saves the chips as the group's repositories", async () => {
    const { save } = await editorOpenedWith();
    fireEvent.focus(combobox());
    fireEvent.click(screen.getByRole("option", { name: "northwind/*" }));

    fireEvent.click(screen.getByRole("button", { name: "Save" }));

    await vi.waitFor(() =>
      expect(save).toHaveBeenCalledWith(
        [{ ...shownOnLedger, repos: ["acme/ledger", "northwind/*"] }, billing],
        [],
      ),
    );
  });

  it("offers no this-repository suggestions away from a pull request", async () => {
    await editorOpenedWith({ pullRequest: null, recentRepositories: ["northwind/search"] });

    fireEvent.focus(combobox());

    expect(suggestions()).toEqual(["northwind/search", "acme/billing", "acme/*"]);
  });
});

describe("the repositories the popup was opened on", () => {
  it("records the repository of the pull request when the popup opens on one", async () => {
    const { recordRepository } = renderApp({ groups: [payments] });

    await vi.waitFor(() => expect(recordRepository.mock.calls).toEqual([["northwind/storefront"]]));
  });

  it("records nothing away from a pull request", async () => {
    const { recordRepository } = renderApp({ groups: [payments], pullRequest: null });
    await screen.findByRole("listitem", { name: "Payments" });

    expect(recordRepository).not.toHaveBeenCalled();
  });
});
