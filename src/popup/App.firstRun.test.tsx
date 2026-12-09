import { cleanup, fireEvent, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { candidate, footer, memoryArea, payments, renderApp, strip } from "./testing/renderApp";

afterEach(cleanup);

const onThisPullRequest = {
  ok: true as const,
  candidates: [
    candidate("leo-martins", { requested: true }),
    candidate("maya-kowalski", { requested: true }),
    candidate("northwind/frontend", { requested: true }),
    candidate("release-helper[bot]", { requested: true }),
    candidate("river-chen"),
  ],
  reviewed: [],
};

const isTicked = (login: string) => screen.getByRole<HTMLInputElement>("checkbox", { name: login }).checked;

describe("App the first time it is used", () => {
  it("says in one sentence what groups are for and ticks the people already requested, bots aside", async () => {
    renderApp({ candidates: onThisPullRequest });

    expect(await screen.findByText("Save the people you ask often as a group.")).toBeTruthy();
    await vi.waitFor(() => expect(isTicked("leo-martins")).toBe(true));
    expect([
      isTicked("maya-kowalski"),
      isTicked("northwind/frontend"),
      isTicked("release-helper[bot]"),
    ]).toEqual([true, true, false]);
    expect(screen.queryByRole("tab")).toBeNull();
    expect(within(await footer()).getByText("3 already requested here")).toBeTruthy();
  });

  it("offers only Save as group, as the primary button, when every ticked person is already requested", async () => {
    renderApp({ candidates: onThisPullRequest });
    await vi.waitFor(() => expect(isTicked("leo-martins")).toBe(true));

    const selection = within(await footer());
    const buttons = selection.getAllByRole("button").map((button) => [button.textContent, button.className]);

    expect(buttons).toEqual([
      ["Clear", "link-button"],
      ["Save as group", "btn btn-primary"],
    ]);
  });

  it("points to ticking people and saving them as a group while nobody is ticked", async () => {
    renderApp({
      candidates: { ok: true, candidates: [candidate("river-chen"), candidate("ada-park")], reviewed: [] },
    });

    expect((await within(await footer()).findByText(/save them as a group/)).textContent).toBe(
      "Tick the people you ask often, then save them as a group",
    );
  });

  it("keeps Request primary on a first run once someone new is ticked", async () => {
    renderApp({
      candidates: { ok: true, candidates: [candidate("river-chen"), candidate("ada-park")], reviewed: [] },
    });
    fireEvent.click(await screen.findByRole("checkbox", { name: "ada-park" }));

    const selection = within(await footer());
    const buttons = selection.getAllByRole("button").map((button) => [button.textContent, button.className]);

    expect(buttons).toEqual([
      ["Clear", "link-button"],
      ["Save as group", "btn"],
      ["Request 1", "btn btn-primary"],
    ]);
  });

  it("saves the ticked people as the first group", async () => {
    const { save } = renderApp({ candidates: onThisPullRequest });
    await vi.waitFor(() => expect(isTicked("leo-martins")).toBe(true));

    fireEvent.click(within(await footer()).getByRole("button", { name: "Save as group" }));
    fireEvent.change(screen.getByRole("textbox", { name: "Name" }), { target: { value: "Storefront" } });
    fireEvent.click(screen.getByRole("button", { name: "Save" }));

    await vi.waitFor(() =>
      expect(save).toHaveBeenCalledWith(
        [
          {
            id: "new-id",
            name: "Storefront",
            members: ["leo-martins", "maya-kowalski", "northwind/frontend"],
          },
        ],
        [],
      ),
    );
  });

  it("does not tick them again on the same pull request once they were unticked", async () => {
    const session = memoryArea().area;
    const first = renderApp({ candidates: onThisPullRequest, session });
    await vi.waitFor(() => expect(isTicked("leo-martins")).toBe(true));
    fireEvent.click(screen.getByRole("checkbox", { name: "leo-martins" }));
    await vi.waitFor(() => expect(isTicked("leo-martins")).toBe(false));
    first.unmount();

    renderApp({ candidates: onThisPullRequest, session });

    await screen.findByRole("checkbox", { name: "river-chen" });
    expect([isTicked("leo-martins"), isTicked("maya-kowalski")]).toEqual([false, true]);
  });

  it("away from a pull request, explains groups and offers New group", async () => {
    renderApp({ pullRequest: null });

    expect(await screen.findByText("Save the people you ask often as a group.")).toBeTruthy();
    expect(
      screen.getByText("Open a pull request to see everyone you can request, or start a group here."),
    ).toBeTruthy();
    expect(screen.getByRole("button", { name: "New group" })).toBeTruthy();
  });
});

describe("App stored state", () => {
  it("shows why stored groups could not be read", async () => {
    renderApp({ pullRequest: null, loadFailure: new Error("groups[0].members: too small") });

    expect((await screen.findByRole("alert")).textContent).toBe(
      "Saved groups could not be read: groups[0].members: too small",
    );
  });

  it("keeps the readable groups and says in the strip how many could not be read", async () => {
    renderApp({ groups: [payments], unreadable: 1, pullRequest: null });

    expect(await screen.findByRole("listitem", { name: "Payments" })).toBeTruthy();
    expect((await strip()).textContent).toContain("1 saved group could not be read and was left out.");
  });
});
