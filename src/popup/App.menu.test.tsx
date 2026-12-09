import { cleanup, fireEvent, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { docs, mobile, openMenu, payments, renderApp } from "./testing/renderApp";

afterEach(cleanup);

const dotsOf = (name: string) => screen.getByRole("button", { name: `More actions for ${name}` });

const focusedLabel = () => document.activeElement?.textContent ?? "";

describe("App group menu", () => {
  it("renders outside the scroll area so no item is clipped", async () => {
    renderApp({ groups: [payments, docs, mobile], pullRequest: null });

    await openMenu("Mobile");

    expect(screen.getByRole("menu").closest(".scroll")).toBeNull();
  });

  it("opens upward when there is no room below the button", async () => {
    vi.spyOn(HTMLElement.prototype, "offsetHeight", "get").mockReturnValue(140);
    vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockReturnValue({
      top: window.innerHeight - 40,
      bottom: window.innerHeight - 14,
      left: 300,
      right: 326,
      width: 26,
      height: 26,
      x: 300,
      y: window.innerHeight - 40,
      toJSON: () => ({}),
    });
    renderApp({ groups: [payments, docs, mobile], pullRequest: null });

    await openMenu("Mobile");

    const { top } = screen.getByRole("menu").style;
    expect(top).toBe(`${window.innerHeight - 40 - 140 - 4}px`);
  });

  it("focuses the first item on open, moves with the arrow keys and closes on Escape with focus back on the button", async () => {
    renderApp({ groups: [payments, docs, mobile], pullRequest: null });

    await openMenu("Docs");
    const focusedFirst = focusedLabel();
    fireEvent.keyDown(screen.getByRole("menu"), { key: "ArrowDown" });
    const afterDown = focusedLabel();
    fireEvent.keyDown(screen.getByRole("menu"), { key: "ArrowDown" });
    fireEvent.keyDown(screen.getByRole("menu"), { key: "ArrowDown" });
    fireEvent.keyDown(screen.getByRole("menu"), { key: "ArrowDown" });
    const afterWrap = focusedLabel();
    fireEvent.keyDown(screen.getByRole("menu"), { key: "ArrowUp" });
    const afterUp = focusedLabel();
    fireEvent.keyDown(screen.getByRole("menu"), { key: "Escape" });

    expect([focusedFirst, afterDown, afterWrap, afterUp]).toEqual(["Edit", "Move up", "Edit", "Delete…"]);
    expect(screen.queryByRole("menu")).toBeNull();
    expect(document.activeElement).toBe(dotsOf("Docs"));
  });

  it("closes on Tab with focus back on the button", async () => {
    renderApp({ groups: [payments, docs], pullRequest: null });

    await openMenu("Payments");
    fireEvent.keyDown(screen.getByRole("menu"), { key: "Tab" });

    expect(screen.queryByRole("menu")).toBeNull();
    expect(document.activeElement).toBe(dotsOf("Payments"));
  });

  it("keeps focus on the moved row's button after Move down and announces the new position", async () => {
    renderApp({ groups: [payments, docs, mobile], pullRequest: null });

    await openMenu("Payments");
    fireEvent.click(screen.getByRole("menuitem", { name: "Move down" }));

    await vi.waitFor(() => expect(document.activeElement).toBe(dotsOf("Payments")));
    expect(screen.getByText("Moved Payments to position 2")).toBeTruthy();
    expect(screen.getByText("Moved Payments to position 2").getAttribute("aria-live")).toBe("polite");
  });

  it("keeps focus on the moved row's button after Move up", async () => {
    renderApp({ groups: [payments, docs, mobile], pullRequest: null });

    await openMenu("Mobile");
    fireEvent.click(screen.getByRole("menuitem", { name: "Move up" }));

    await vi.waitFor(() => expect(document.activeElement).toBe(dotsOf("Mobile")));
    expect(screen.getByText("Moved Mobile to position 2")).toBeTruthy();
  });
});
