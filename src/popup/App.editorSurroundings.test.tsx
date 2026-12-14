import { cleanup, fireEvent, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { AppProps } from "./App";
import {
  chooseFromMenu,
  openMenu,
  outcome,
  payments,
  renderApp,
  type RenderOptions,
} from "./testing/renderApp";

afterEach(cleanup);

const requestedFromPayments = async (options: RenderOptions = {}) => {
  const requestReview = vi.fn<AppProps["requestReview"]>().mockResolvedValue({
    ok: true,
    outcome: outcome({ added: ["maya-kowalski"] }),
  });
  const rendered = renderApp({ groups: [payments], requestReview, ...options });
  fireEvent.click(await screen.findByRole("button", { name: "Request Payments" }));
  await screen.findByRole("button", { name: "Remove" });
  return rendered;
};

const openEditor = async () => {
  await openMenu("Payments");
  chooseFromMenu("Edit");
  await screen.findByRole("heading", { name: "Edit group" });
};

const stripState = () => ({
  removeButtons: screen.queryAllByRole("button", { name: "Remove" }).length,
  statuses: screen.queryAllByRole("status").length,
});

const STRIP_SHOWING = { removeButtons: 1, statuses: 1 };
const STRIP_HIDDEN = { removeButtons: 0, statuses: 0 };

describe("the message strip around the group editor", () => {
  it("is hidden while a group is edited", async () => {
    await requestedFromPayments();

    await openEditor();

    expect(stripState()).toEqual(STRIP_HIDDEN);
  });

  it("returns with its Remove after Cancel", async () => {
    await requestedFromPayments();
    await openEditor();

    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));

    await screen.findByRole("button", { name: "Request Payments" });
    expect(stripState()).toEqual(STRIP_SHOWING);
  });

  it("returns with its Remove after Back", async () => {
    await requestedFromPayments();
    await openEditor();

    fireEvent.click(screen.getByRole("button", { name: "Back" }));

    await screen.findByRole("button", { name: "Request Payments" });
    expect(stripState()).toEqual(STRIP_SHOWING);
  });

  it("returns with its Remove after Save, and Remove still works", async () => {
    const { removeReviewers } = await requestedFromPayments();
    await openEditor();

    fireEvent.click(screen.getByRole("button", { name: "Save" }));

    await screen.findByRole("button", { name: "Request Payments" });
    const afterSave = stripState();
    fireEvent.click(screen.getByRole("button", { name: "Remove" }));
    await vi.waitFor(() => expect(removeReviewers).toHaveBeenCalledWith(["maya-kowalski"]));
    expect(afterSave).toEqual(STRIP_SHOWING);
  });

  it("returns with its Remove after Delete", async () => {
    await requestedFromPayments({ groups: [payments, { ...payments, id: "other", name: "Other" }] });
    await openEditor();

    fireEvent.click(screen.getByRole("button", { name: "Delete group" }));
    fireEvent.click(
      within(screen.getByRole("dialog", { name: "Delete Payments?" })).getByRole("button", {
        name: "Delete",
      }),
    );

    await screen.findByRole("listitem", { name: "Other" });
    expect(stripState()).toEqual(STRIP_SHOWING);
  });
});

describe("the repository suggestions in the group editor", () => {
  const openSuggestions = async () => {
    renderApp({ groups: [payments] });
    await openEditor();
    fireEvent.click(screen.getByText("More options"));
    const field = screen.getByRole<HTMLInputElement>("combobox", { name: "Show first on" });
    fireEvent.focus(field);
    return field;
  };

  it("float over the editor instead of sitting inside its scroll area", async () => {
    await openSuggestions();

    const list = screen.getByRole("listbox", { name: "Repository suggestions" });

    expect({
      insideScrollArea: list.closest(".scroll") !== null,
      insideEditorView: list.closest(".popup") !== null,
      parent: list.parentElement?.tagName,
      position: list.style.position,
    }).toEqual({ insideScrollArea: false, insideEditorView: false, parent: "BODY", position: "fixed" });
  });

  it("keep the combobox wiring and the keyboard", async () => {
    const field = await openSuggestions();

    fireEvent.keyDown(field, { key: "ArrowDown" });
    const highlighted = field.getAttribute("aria-activedescendant");
    const option = screen.getByRole("option", { selected: true });
    const listId = screen.getByRole("listbox").id;
    const controls = field.getAttribute("aria-controls");
    fireEvent.keyDown(field, { key: "Enter" });

    expect({
      controls: controls === listId,
      highlightedIsTheOption: highlighted === option.id,
      chips: within(screen.getByRole("list", { name: "Repositories" }))
        .getAllByRole("listitem")
        .map((chip) => chip.getAttribute("aria-label")),
    }).toEqual({
      controls: true,
      highlightedIsTheOption: true,
      chips: ["northwind/storefront"],
    });
  });

  it("close when the editor scrolls", async () => {
    const field = await openSuggestions();
    vi.spyOn(field, "getBoundingClientRect").mockReturnValue(new DOMRect(0, 40, 200, 24));

    fireEvent.scroll(document.querySelector<HTMLElement>(".scroll.editor") ?? document.body);

    expect(screen.queryAllByRole("listbox")).toEqual([]);
  });
});
