import { cleanup, fireEvent, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { Group } from "../groups/group";
import {
  candidate,
  chooseFromMenu,
  docs,
  footer,
  openMenu,
  payments,
  platform,
  renderApp,
  strip,
} from "./testing/renderApp";

afterEach(cleanup);

const field = (name: string) => screen.getByRole<HTMLInputElement>("textbox", { name });

const addPattern = (pattern: string) => {
  const input = screen.getByRole<HTMLInputElement>("combobox", { name: "Show first on" });
  fireEvent.change(input, { target: { value: pattern } });
  fireEvent.keyDown(input, { key: "Enter" });
};

const chips = () =>
  within(screen.getByRole("list", { name: "Members" }))
    .getAllByRole("listitem")
    .map((chip) => chip.getAttribute("aria-label"));

const openEditor = async (groupName: string) => {
  await openMenu(groupName);
  chooseFromMenu("Edit");
  await screen.findByRole("heading", { name: "Edit group" });
};

describe("App editing a group", () => {
  it("keeps More options open when Ask goes to Some and back to Everyone", async () => {
    renderApp({ groups: [payments, docs] });
    await openEditor("Payments");
    const moreOptions = screen.getByText("More options").closest("details");

    fireEvent.click(screen.getByText("More options"));
    const openedByClick = moreOptions?.open;
    fireEvent.click(screen.getByRole("radio", { name: "Some" }));
    const afterSome = moreOptions?.open;
    fireEvent.click(screen.getByRole("radio", { name: "Everyone" }));

    expect([openedByClick, afterSome, moreOptions?.open]).toEqual([true, true, true]);
  });

  it("edits the name, the members as chips and the options in its own view, and saves", async () => {
    const { save } = renderApp({
      groups: [payments, docs],
      searches: { tom: [candidate("tomas-marin", { description: "Tomas Marin" })] },
    });
    await openEditor("Payments");

    fireEvent.change(field("Name"), { target: { value: "Payments team" } });
    fireEvent.click(screen.getByRole("button", { name: "Remove sam-okafor" }));
    fireEvent.change(screen.getByRole("combobox", { name: "Add people" }), { target: { value: "tom" } });
    fireEvent.click(await screen.findByRole("option", { name: /tomas-marin/ }));
    fireEvent.click(screen.getByRole("radio", { name: "Some" }));
    fireEvent.change(screen.getByRole("spinbutton", { name: "How many to ask" }), { target: { value: "2" } });
    addPattern("northwind/storefront");
    addPattern("northwind/*");
    expect(chips()).toEqual(["priya-nair", "maya-kowalski", "tomas-marin"]);
    fireEvent.click(screen.getByRole("button", { name: "Save" }));

    await vi.waitFor(() =>
      expect(save).toHaveBeenCalledWith(
        [
          {
            id: "payments",
            name: "Payments team",
            members: ["priya-nair", "maya-kowalski", "tomas-marin"],
            ask: 2,
            repos: ["northwind/storefront", "northwind/*"],
          },
          docs,
        ],
        [],
      ),
    );
    expect(await screen.findByRole("listitem", { name: "Payments team" })).toBeTruthy();
  });

  it("adds typed logins with Enter and names the ones that are not logins", async () => {
    const { save } = renderApp({ groups: [payments], pullRequest: null });
    await openEditor("Payments");

    fireEvent.change(screen.getByRole("combobox", { name: "Add people" }), {
      target: { value: "@ada-park, ex@mple, northwind/frontend" },
    });
    fireEvent.keyDown(screen.getByRole("combobox", { name: "Add people" }), { key: "Enter" });

    expect(chips()).toEqual(["priya-nair", "sam-okafor", "maya-kowalski", "ada-park", "northwind/frontend"]);
    expect(screen.getByRole("alert").textContent).toBe("Not GitHub logins: ex@mple");
    expect(save).not.toHaveBeenCalled();
  });

  it("refuses to save without a name, without members, with a bad pattern or a bad number to ask", async () => {
    const { save } = renderApp({ groups: [{ ...payments, members: ["priya-nair"] }] });
    await openEditor("Payments");
    const problemAfterSaving = () => {
      fireEvent.click(screen.getByRole("button", { name: "Save" }));
      return screen.getByRole("alert").textContent;
    };

    fireEvent.change(field("Name"), { target: { value: " " } });
    const noName = problemAfterSaving();
    fireEvent.change(field("Name"), { target: { value: "Payments" } });
    fireEvent.click(screen.getByRole("radio", { name: "Some" }));
    fireEvent.change(screen.getByRole("spinbutton", { name: "How many to ask" }), { target: { value: "0" } });
    const badAsk = problemAfterSaving();
    fireEvent.click(screen.getByRole("radio", { name: "Everyone" }));
    fireEvent.click(screen.getByRole("button", { name: "Remove priya-nair" }));
    const noMembers = problemAfterSaving();

    expect([noName, badAsk, noMembers]).toEqual([
      "Give the group a name.",
      "Ask a whole number of people, 1 or more, or choose Everyone.",
      "Add at least one GitHub login.",
    ]);
    expect(save).not.toHaveBeenCalled();
  });

  it("refuses to save a draft that holds a pattern that is not owner/repo or owner/*, showing it as a chip to remove", async () => {
    const { save } = renderApp({
      groups: [payments],
      draft: {
        editing: {
          groupId: "payments",
          name: "Payments",
          members: ["priya-nair"],
          ask: "",
          repos: "storefront",
          fromTicks: false,
        },
      },
    });
    await screen.findByRole("heading", { name: "Edit group" });

    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    const problem = screen.getByRole("alert").textContent;
    fireEvent.click(screen.getByRole("button", { name: "Remove storefront" }));
    fireEvent.click(screen.getByRole("button", { name: "Save" }));

    expect(problem).toBe("Not owner/repo or owner/* patterns: storefront");
    await vi.waitFor(() => expect(save).toHaveBeenCalledWith([{ ...payments, members: ["priya-nair"] }], []));
  });

  it("goes back to the list without saving on Cancel or Back", async () => {
    const { save } = renderApp({ groups: [payments] });
    await openEditor("Payments");
    fireEvent.change(field("Name"), { target: { value: "Renamed" } });

    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    await openEditor("Payments");
    fireEvent.click(screen.getByRole("button", { name: "Back" }));

    expect(await screen.findByRole("listitem", { name: "Payments" })).toBeTruthy();
    expect(save).not.toHaveBeenCalled();
  });

  it("deletes the group from the edit view after confirming", async () => {
    const { save } = renderApp({ groups: [payments, docs] });
    await openEditor("Payments");

    fireEvent.click(screen.getByRole("button", { name: "Delete group" }));
    fireEvent.click(
      within(screen.getByRole("dialog", { name: "Delete Payments?" })).getByRole("button", {
        name: "Delete",
      }),
    );

    await vi.waitFor(() => expect(save).toHaveBeenCalledWith([docs], ["payments"]));
    expect(await screen.findByRole("listitem", { name: "Docs" })).toBeTruthy();
  });

  it("opens again on the group being edited when the popup closed mid-edit", async () => {
    renderApp({
      groups: [payments],
      draft: {
        editing: {
          groupId: "payments",
          name: "Payments tea",
          members: ["priya-nair"],
          ask: "",
          repos: "",
          fromTicks: false,
        },
      },
    });

    expect(await screen.findByRole("heading", { name: "Edit group" })).toBeTruthy();
    expect(field("Name").value).toBe("Payments tea");
    expect(chips()).toEqual(["priya-nair"]);
  });

  it("removes members no longer on GitHub in one click", async () => {
    const withGone: Group = { ...platform, members: ["river-chen", "renamed-person"] };
    renderApp({ groups: [withGone], directory: { people: {}, gone: ["renamed-person"] } });
    await openEditor("Platform");

    fireEvent.click(screen.getByRole("button", { name: "Remove 1 no longer on GitHub" }));

    expect(chips()).toEqual(["river-chen"]);
  });
});

describe("App creating a group", () => {
  it("creates a group from New group", async () => {
    const { save } = renderApp({ groups: [docs], pullRequest: null });

    fireEvent.click(await screen.findByRole("button", { name: "New group" }));
    fireEvent.change(field("Name"), { target: { value: "Security" } });
    fireEvent.change(screen.getByRole("combobox", { name: "Add people" }), {
      target: { value: "ada-park tomas-marin" },
    });
    fireEvent.keyDown(screen.getByRole("combobox", { name: "Add people" }), { key: "Enter" });
    fireEvent.click(screen.getByRole("button", { name: "Save" }));

    await vi.waitFor(() =>
      expect(save).toHaveBeenCalledWith(
        [docs, { id: "new-id", name: "Security", members: ["ada-park", "tomas-marin"] }],
        [],
      ),
    );
  });

  it("saves the people ticked on the People tab as a group, then clears those ticks", async () => {
    const { save } = renderApp({ groups: [docs] });
    fireEvent.click(await screen.findByRole("tab", { name: "People" }));
    fireEvent.click(await screen.findByRole("checkbox", { name: "ada-park" }));
    fireEvent.click(await screen.findByRole("checkbox", { name: "tomas-marin" }));

    fireEvent.click(within(await footer()).getByRole("button", { name: "Save as group" }));
    expect(screen.getByRole("heading", { name: "New group" })).toBeTruthy();
    fireEvent.change(field("Name"), { target: { value: "Security" } });
    fireEvent.click(screen.getByRole("button", { name: "Save" }));

    await vi.waitFor(() =>
      expect(save).toHaveBeenCalledWith(
        [docs, { id: "new-id", name: "Security", members: ["ada-park", "tomas-marin"] }],
        [],
      ),
    );
    expect((await screen.findByRole<HTMLInputElement>("checkbox", { name: "ada-park" })).checked).toBe(false);
  });

  it("shows why a save failed in the message strip and the stored groups again", async () => {
    renderApp({ groups: [docs], pullRequest: null, saveFailure: new Error("QUOTA_BYTES quota exceeded") });

    fireEvent.click(await screen.findByRole("button", { name: "New group" }));
    fireEvent.change(field("Name"), { target: { value: "Security" } });
    fireEvent.change(screen.getByRole("combobox", { name: "Add people" }), { target: { value: "ada-park" } });
    fireEvent.keyDown(screen.getByRole("combobox", { name: "Add people" }), { key: "Enter" });
    fireEvent.click(screen.getByRole("button", { name: "Save" }));

    expect((await strip()).textContent).toContain("Groups could not be saved: QUOTA_BYTES quota exceeded");
    expect(screen.queryByRole("listitem", { name: "Security" })).toBeNull();
  });
});
