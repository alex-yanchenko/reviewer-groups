import { act, cleanup, fireEvent, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import type { PopupTab } from "./lastTab";
import { chooseFromMenu, docs, groupRow, openMenu, payments, platform, renderApp } from "./testing/renderApp";

afterEach(cleanup);

const filterBox = () => screen.getByRole<HTMLInputElement>("searchbox", { name: "Filter groups" });

const goToTab = (name: string) => fireEvent.click(screen.getByRole("tab", { name }));

const scrollArea = () => {
  const area = document.querySelector<HTMLElement>(".scroll");
  if (area === null) throw new Error("no scroll area");
  return area;
};

describe("App Groups tab view state", () => {
  it("keeps the filter text after switching tabs and back", async () => {
    renderApp({ groups: [payments, docs] });
    await groupRow("Payments");
    fireEvent.change(filterBox(), { target: { value: "doc" } });

    goToTab("People");
    goToTab("Groups");

    expect(filterBox().value).toBe("doc");
    expect(screen.queryByRole("listitem", { name: "Payments" })).toBeNull();
  });

  it("keeps the filter text after opening the editor and coming back", async () => {
    renderApp({ groups: [payments, docs] });
    await groupRow("Payments");
    fireEvent.change(filterBox(), { target: { value: "doc" } });

    await openMenu("Docs");
    chooseFromMenu("Edit");
    fireEvent.click(await screen.findByRole("button", { name: "Back" }));

    expect((await screen.findByRole<HTMLInputElement>("searchbox", { name: "Filter groups" })).value).toBe(
      "doc",
    );
  });

  it("keeps Edit list mode after switching tabs and back", async () => {
    renderApp({ groups: [payments, platform] });
    fireEvent.click(await screen.findByRole("button", { name: "Edit list" }));

    goToTab("People");
    goToTab("Groups");

    expect(screen.getByText("Tick the groups to show first on northwind/storefront.")).toBeTruthy();
  });

  it("keeps the scroll position after switching tabs and back", async () => {
    renderApp({ groups: [payments, docs] });
    await groupRow("Payments");
    scrollArea().scrollTop = 120;
    fireEvent.scroll(scrollArea());

    goToTab("People");
    goToTab("Groups");

    expect(scrollArea().scrollTop).toBe(120);
  });
});

describe("App remembered tab", () => {
  it("renders no tab content until the stored tab has loaded, then opens on it", async () => {
    let storedTab: (tab: PopupTab) => void = () => undefined;
    const loading = new Promise<PopupTab>((done) => {
      storedTab = done;
    });
    renderApp({ groups: [payments], lastTab: loading });

    await act(() => new Promise((done) => setTimeout(done, 20)));
    const whileLoading = [
      screen.queryAllByRole("tab").length,
      screen.queryAllByRole("listitem").length,
      screen.queryAllByRole("searchbox").length,
    ];
    storedTab("people");

    expect(whileLoading).toEqual([0, 0, 0]);
    expect((await screen.findByRole("tab", { name: "People" })).getAttribute("aria-selected")).toBe("true");
    expect(screen.queryByRole("searchbox", { name: "Filter groups" })).toBeNull();
  });

  it("opens on Groups when the stored tab never loads", async () => {
    renderApp({ groups: [payments], lastTab: new Promise<PopupTab>(() => undefined) });

    const groupsTab = await screen.findByRole("tab", { name: "Groups" }, { timeout: 1500 });

    expect(groupsTab.getAttribute("aria-selected")).toBe("true");
    expect(await screen.findByRole("listitem", { name: "Payments" })).toBeTruthy();
  });

  it("points only the selected tab at a rendered panel", async () => {
    renderApp({ groups: [payments] });

    const tabs = await screen.findAllByRole("tab");

    expect(tabs.map((tab) => [tab.id, tab.getAttribute("aria-controls")])).toEqual([
      ["tab-groups", "panel-groups"],
      ["tab-people", null],
    ]);
    expect(document.getElementById("panel-groups")).toBeTruthy();
  });
});
