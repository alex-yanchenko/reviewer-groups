import { cleanup, fireEvent, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  chooseFromMenu,
  docs,
  groupRow,
  mobile,
  openMenu,
  payments,
  platform,
  renderApp,
  web,
} from "./testing/renderApp";

const focusWatchers: AbortController[] = [];

afterEach(() => {
  cleanup();
  focusWatchers.splice(0).forEach((watcher) => watcher.abort());
});

const dotsOf = (name: string) => screen.getByRole("button", { name: `More actions for ${name}` });

const focusedLabel = () => document.activeElement?.textContent ?? "";

const pressKey = (key: string, init: KeyboardEventInit = {}) =>
  fireEvent.keyDown(document.activeElement ?? document.body, { key, ...init });

const pressEnter = () => fireEvent.click(document.activeElement ?? document.body);

const menuFocusesWithVisibility = () => {
  const seen: string[] = [];
  const watcher = new AbortController();
  focusWatchers.push(watcher);
  document.addEventListener(
    "focusin",
    (event) => {
      if (!(event.target instanceof Element)) return;
      const menu = event.target.closest<HTMLElement>(".menu");
      if (menu !== null) seen.push(`${event.target.textContent}:${menu.style.visibility}`);
    },
    { signal: watcher.signal },
  );
  return seen;
};

const popupRoot = () => {
  const root = document.querySelector<HTMLElement>(".popup");
  if (root === null) throw new Error("no popup root");
  return root;
};

const scrollArea = () => {
  const area = document.querySelector<HTMLElement>(".scroll");
  if (area === null) throw new Error("no scroll area");
  return area;
};

const roomBelowTheButtonOf = (bottom: number, menuHeight: number) => {
  vi.spyOn(HTMLElement.prototype, "offsetHeight", "get").mockReturnValue(menuHeight);
  vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockReturnValue({
    top: bottom - 26,
    bottom,
    left: 300,
    right: 326,
    width: 26,
    height: 26,
    x: 300,
    y: bottom - 26,
    toJSON: () => ({}),
  });
};

describe("App group menu", () => {
  it("renders directly in the page body, fixed to the window, so no item is clipped by the scroll area", async () => {
    renderApp({ groups: [payments, docs, mobile], pullRequest: null });

    await openMenu("Mobile");

    const menu = screen.getByRole("menu");
    expect([menu.parentElement, menu.closest(".scroll"), menu.style.position]).toEqual([
      document.body,
      null,
      "fixed",
    ]);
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

  it("gives a short popup the height the menu needs, and takes it back when the menu closes", async () => {
    vi.spyOn(window, "innerHeight", "get").mockReturnValue(200);
    roomBelowTheButtonOf(190, 140);
    renderApp({ groups: [payments], pullRequest: null });

    const heightBefore = popupRoot().style.minHeight;
    await openMenu("Payments");
    const whileOpen = [screen.getByRole("menu").style.top, popupRoot().style.minHeight];
    pressKey("Escape");

    expect([heightBefore, whileOpen, popupRoot().style.minHeight]).toEqual(["", ["194px", "334px"], ""]);
  });

  it("opens upward and gives the height back when Chrome stops the window short of it, as at 150% zoom", async () => {
    const innerHeight = vi.spyOn(window, "innerHeight", "get").mockReturnValue(200);
    roomBelowTheButtonOf(190, 140);
    renderApp({ groups: [payments], pullRequest: null });

    await openMenu("Payments");
    innerHeight.mockReturnValue(300);
    fireEvent(window, new Event("resize"));

    expect([screen.getByRole("menu").style.top, popupRoot().style.minHeight]).toEqual(["20px", ""]);
  });

  it("gives a short popup the height the delete confirmation needs too", async () => {
    vi.spyOn(window, "innerHeight", "get").mockReturnValue(200);
    roomBelowTheButtonOf(190, 90);
    renderApp({ groups: [payments], pullRequest: null });

    await openMenu("Payments");
    chooseFromMenu("Delete…");

    expect(popupRoot().style.minHeight).toBe("284px");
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
    expect(document.activeElement?.closest("li")?.previousElementSibling?.getAttribute("aria-label")).toBe(
      "Docs",
    );
    expect(screen.getByText("Moved Payments to position 2").getAttribute("aria-live")).toBe("polite");
  });

  it("keeps focus on the moved row's button after Move up", async () => {
    renderApp({ groups: [payments, docs, mobile], pullRequest: null });

    await openMenu("Mobile");
    fireEvent.click(screen.getByRole("menuitem", { name: "Move up" }));

    await vi.waitFor(() => expect(document.activeElement).toBe(dotsOf("Mobile")));
    expect(document.activeElement?.closest("li")?.nextElementSibling?.getAttribute("aria-label")).toBe(
      "Docs",
    );
    expect(screen.getByText("Moved Mobile to position 2")).toBeTruthy();
  });

  it("does not move focus to a row on a later reorder after a Move that changed nothing", async () => {
    let storedOrder: (ids: string[]) => void = () => undefined;
    const loading = new Promise<string[]>((done) => {
      storedOrder = done;
    });
    renderApp({ groups: [platform, web], loadRepoOrder: () => loading });

    await groupRow("Platform");
    await openMenu("Platform");
    chooseFromMenu("Move down");
    screen.getByRole("searchbox", { name: "Filter groups" }).focus();
    storedOrder(["web", "platform"]);

    await vi.waitFor(() =>
      expect(
        Array.from(document.querySelectorAll(".rows li")).map((row) => row.getAttribute("aria-label")),
      ).toEqual(["Storefront web", "Platform"]),
    );
    expect(document.activeElement).toBe(screen.getByRole("searchbox", { name: "Filter groups" }));
  });
});

describe("App group menu keyboard flow", () => {
  it("confirms a delete from the keyboard alone, with focus on a visible Cancel that Tab and Shift+Tab cycle", async () => {
    const { save } = renderApp({ groups: [payments, docs, mobile], pullRequest: null });
    const focuses = menuFocusesWithVisibility();

    await openMenu("Payments");
    pressKey("ArrowDown");
    pressKey("ArrowDown");
    pressEnter();
    const labels = [focusedLabel()];
    pressKey("Tab");
    labels.push(focusedLabel());
    pressKey("Tab");
    labels.push(focusedLabel());
    pressKey("Tab", { shiftKey: true });
    labels.push(focusedLabel());
    pressEnter();

    expect(labels).toEqual(["Cancel", "Delete", "Cancel", "Delete"]);
    await vi.waitFor(() => expect(save).toHaveBeenCalledWith([docs, mobile], ["payments"]));
    expect(focuses).toEqual([
      "Edit:visible",
      "Move down:visible",
      "Delete…:visible",
      "Cancel:visible",
      "Delete:visible",
      "Cancel:visible",
      "Delete:visible",
    ]);
  });

  it("closes the confirmation on Escape with focus back on the button", async () => {
    renderApp({ groups: [payments, docs], pullRequest: null });

    await openMenu("Payments");
    chooseFromMenu("Delete…");
    pressKey("Escape");

    expect(screen.queryByRole("dialog")).toBeNull();
    expect(document.activeElement).toBe(dotsOf("Payments"));
  });

  it("cancels the confirmation with Enter on Cancel, with focus back on the button", async () => {
    renderApp({ groups: [payments, docs], pullRequest: null });

    await openMenu("Payments");
    chooseFromMenu("Delete…");
    pressEnter();

    expect(screen.queryByRole("dialog")).toBeNull();
    expect(document.activeElement).toBe(dotsOf("Payments"));
  });
});

describe("App focus after a delete from the menu", () => {
  const deleteFromMenu = async (name: string) => {
    await openMenu(name);
    chooseFromMenu("Delete…");
    fireEvent.click(screen.getByRole("button", { name: "Delete" }));
  };

  it("moves focus to the button of the row that took the deleted row's place", async () => {
    renderApp({ groups: [payments, docs, mobile], pullRequest: null });

    await deleteFromMenu("Docs");

    await vi.waitFor(() => expect(document.activeElement).toBe(dotsOf("Mobile")));
  });

  it("moves focus to the previous row's button when the last row was deleted", async () => {
    renderApp({ groups: [payments, docs, mobile], pullRequest: null });

    await deleteFromMenu("Mobile");

    await vi.waitFor(() => expect(document.activeElement).toBe(dotsOf("Docs")));
  });

  it("moves focus to the section's link when the section is left empty", async () => {
    renderApp({ groups: [payments, platform] });

    await deleteFromMenu("Platform");

    await vi.waitFor(() =>
      expect(document.activeElement).toBe(screen.getByRole("button", { name: "Edit list" })),
    );
  });
});

describe("App group menu while the popup changes under it", () => {
  it("closes when the scroll area scrolls, with focus back on the button", async () => {
    renderApp({ groups: [payments, docs, mobile], pullRequest: null });

    await openMenu("Docs");
    fireEvent.scroll(scrollArea());

    expect(screen.queryByRole("menu")).toBeNull();
    expect(document.activeElement).toBe(dotsOf("Docs"));
  });

  it("closes the delete confirmation when the scroll area scrolls", async () => {
    renderApp({ groups: [payments, docs, mobile], pullRequest: null });

    await openMenu("Docs");
    chooseFromMenu("Delete…");
    fireEvent.scroll(scrollArea());

    expect(screen.queryByRole("dialog")).toBeNull();
    expect(document.activeElement).toBe(dotsOf("Docs"));
  });

  it("stays open when something that does not contain the row scrolls", async () => {
    renderApp({ groups: [payments, docs, mobile], pullRequest: null });
    const elsewhere = document.body.appendChild(document.createElement("div"));

    await openMenu("Docs");
    fireEvent.scroll(elsewhere);

    expect(screen.getByRole("menu")).toBeTruthy();
  });

  it("closes when the popup gets shorter", async () => {
    renderApp({ groups: [payments, docs, mobile], pullRequest: null });

    await openMenu("Docs");
    vi.spyOn(window, "innerHeight", "get").mockReturnValue(window.innerHeight - 100);
    fireEvent(window, new Event("resize"));

    expect(screen.queryByRole("menu")).toBeNull();
    expect(document.activeElement).toBe(dotsOf("Docs"));
  });

  it("stays open when the popup grows to make room for the menu", async () => {
    renderApp({ groups: [payments, docs, mobile], pullRequest: null });

    await openMenu("Docs");
    vi.spyOn(window, "innerHeight", "get").mockReturnValue(window.innerHeight + 100);
    fireEvent(window, new Event("resize"));

    expect(screen.getByRole("menu")).toBeTruthy();
  });

  it("closes when its row goes away", async () => {
    renderApp({ groups: [payments, docs, mobile], pullRequest: null });

    await openMenu("Docs");
    fireEvent.change(screen.getByRole("searchbox", { name: "Filter groups" }), { target: { value: "pay" } });

    expect(screen.queryByRole("menu")).toBeNull();
  });
});
