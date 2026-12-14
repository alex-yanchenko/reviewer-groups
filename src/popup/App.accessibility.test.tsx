import { cleanup, fireEvent, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { AppProps } from "./App";
import {
  chooseFromMenu,
  docs,
  footer,
  groupRow,
  openMenu,
  outcome,
  payments,
  platform,
  renderApp,
  tickGroup,
} from "./testing/renderApp";

afterEach(cleanup);

const deferred = <Value,>() => {
  let resolve: (value: Value) => void = () => undefined;
  const promise = new Promise<Value>((done) => {
    resolve = done;
  });
  return { promise, resolve };
};

const tabState = () =>
  screen
    .getAllByRole("tab")
    .map((tab) => [tab.getAttribute("aria-label"), tab.tabIndex, tab.getAttribute("aria-selected")]);

describe("App tabs", () => {
  it("puts only the selected tab in the tab order", async () => {
    renderApp({ groups: [payments] });
    await screen.findByRole("tab", { name: "Groups" });

    expect(tabState()).toEqual([
      ["Groups", 0, "true"],
      ["People", -1, "false"],
    ]);
  });

  it("moves between tabs with the arrow keys, Home and End, focusing the chosen tab", async () => {
    renderApp({ groups: [payments] });
    const groupsTab = await screen.findByRole("tab", { name: "Groups" });

    fireEvent.keyDown(groupsTab, { key: "ArrowRight" });
    const afterRight = [document.activeElement?.getAttribute("aria-label"), ...tabState().flat()];
    fireEvent.keyDown(screen.getByRole("tab", { name: "People" }), { key: "Home" });
    const afterHome = document.activeElement?.getAttribute("aria-label");
    fireEvent.keyDown(screen.getByRole("tab", { name: "Groups" }), { key: "End" });
    const afterEnd = document.activeElement?.getAttribute("aria-label");
    fireEvent.keyDown(screen.getByRole("tab", { name: "People" }), { key: "ArrowRight" });

    expect([afterRight, afterHome, afterEnd, document.activeElement?.getAttribute("aria-label")]).toEqual([
      ["People", "Groups", -1, "false", "People", 0, "true"],
      "Groups",
      "People",
      "Groups",
    ]);
  });
});

describe("App group row names", () => {
  it("puts the hint in the checkbox's accessible name", async () => {
    renderApp({ groups: [payments, platform] });

    expect(await screen.findByRole("checkbox", { name: "Payments, 2 reviewed" })).toBeTruthy();
    expect(await screen.findByRole("checkbox", { name: "Platform, 3 reviewed" })).toBeTruthy();
  });

  it("names the count for assistive technology as well as in its title", async () => {
    renderApp({ groups: [payments, platform] });

    const platformRow = await groupRow("Platform");
    const paymentsRow = await groupRow("Payments");

    expect(within(platformRow).getByRole("img", { name: "3 of 7 asked" }).textContent).toBe("3/7");
    expect(within(paymentsRow).getByRole("img", { name: "3 people" }).textContent).toBe("3");
  });

  it("marks the send button busy while its request is in flight", async () => {
    const reply = deferred<Awaited<ReturnType<AppProps["requestReview"]>>>();
    renderApp({ groups: [payments], requestReview: () => reply.promise });

    fireEvent.click(await screen.findByRole("button", { name: "Request Payments" }));

    await vi.waitFor(() =>
      expect(screen.getByRole("button", { name: "Request Payments" }).getAttribute("aria-busy")).toBe("true"),
    );
    reply.resolve({ ok: true, outcome: outcome({ added: ["maya-kowalski"] }) });
  });

  it("marks the footer's Request button busy while its request is in flight", async () => {
    const reply = deferred<Awaited<ReturnType<AppProps["requestReview"]>>>();
    renderApp({ groups: [docs], requestReview: () => reply.promise });
    await tickGroup("Docs");

    fireEvent.click(within(await footer()).getByRole("button", { name: /^Request \d/ }));

    const busyButton = await within(await footer()).findByRole("button", { name: "Requesting…" });
    expect(busyButton.getAttribute("aria-busy")).toBe("true");
    reply.resolve({ ok: true, outcome: outcome({ added: ["maya-kowalski"] }) });
  });
});

describe("App group editor keyboard", () => {
  it("goes back to the list on Escape", async () => {
    renderApp({ groups: [payments] });
    await openMenu("Payments");
    chooseFromMenu("Edit");
    await screen.findByRole("heading", { name: "Edit group" });

    fireEvent.keyDown(screen.getByRole("textbox", { name: "Name" }), { key: "Escape" });

    expect(screen.queryByRole("heading", { name: "Edit group" })).toBeNull();
    expect(await screen.findByRole("listitem", { name: "Payments" })).toBeTruthy();
  });

  it("closes a delete confirmation on Escape and stays in the editor", async () => {
    renderApp({ groups: [payments] });
    await openMenu("Payments");
    chooseFromMenu("Edit");
    fireEvent.click(await screen.findByRole("button", { name: "Delete group" }));

    fireEvent.keyDown(screen.getByRole("dialog", { name: "Delete Payments?" }), { key: "Escape" });

    expect([
      screen.queryByRole("dialog", { name: "Delete Payments?" }),
      screen.getByRole("heading", { name: "Edit group" }).textContent,
    ]).toEqual([null, "Edit group"]);
  });
});
