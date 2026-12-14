import { cleanup, fireEvent, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { Group } from "../groups/group";
import {
  chooseFromMenu,
  docs,
  frontend,
  groupRow,
  mobile,
  namesIn,
  oncall,
  openMenu,
  payments,
  platform,
  renderApp,
  section,
  web,
} from "./testing/renderApp";

afterEach(cleanup);

describe("App This repository section", () => {
  it("lists the groups linked to the pull request's repository first, and only there", async () => {
    renderApp({ groups: [payments, platform, web] });

    await section("This repository");
    expect(await namesIn("This repository")).toEqual(["Platform", "Storefront web"]);
    expect(await namesIn("All groups")).toEqual(["Payments"]);
  });

  it("orders This repository by the order kept for that repository", async () => {
    renderApp({
      groups: [payments, platform, web],
      repoOrders: { "northwind/storefront": ["web", "deleted"] },
    });

    await vi.waitFor(async () =>
      expect(await namesIn("This repository")).toEqual(["Storefront web", "Platform"]),
    );
  });

  it("moves a group down within This repository and saves only that repository's order", async () => {
    const { saveRepoOrder, save } = renderApp({ groups: [payments, platform, web] });

    await openMenu("Platform");
    chooseFromMenu("Move down");

    await vi.waitFor(async () =>
      expect(await namesIn("This repository")).toEqual(["Storefront web", "Platform"]),
    );
    expect(saveRepoOrder).toHaveBeenCalledWith("northwind/storefront", ["web", "platform"]);
    expect(save).not.toHaveBeenCalled();
  });

  it("drops a deleted group from the repository's order, and removes the order once no group is left in it", async () => {
    const { saveRepoOrder } = renderApp({
      groups: [payments, platform, web],
      repoOrders: { "northwind/storefront": ["web", "platform"] },
    });

    await openMenu("Storefront web");
    chooseFromMenu("Delete…");
    fireEvent.click(screen.getByRole("button", { name: "Delete" }));
    await vi.waitFor(() => expect(saveRepoOrder).toHaveBeenCalledTimes(1));
    await openMenu("Platform");
    chooseFromMenu("Delete…");
    fireEvent.click(screen.getByRole("button", { name: "Delete" }));

    await vi.waitFor(() =>
      expect(saveRepoOrder.mock.calls).toEqual([
        ["northwind/storefront", ["platform"]],
        ["northwind/storefront", []],
      ]),
    );
  });

  it("offers no Move up on the first row of a section", async () => {
    renderApp({ groups: [payments, platform, web] });

    await openMenu("Platform");

    expect(screen.getByRole("menuitem", { name: "Move up" }).hasAttribute("disabled")).toBe(true);
  });

  it("unticking an exact pattern that a wildcard also covers removes the exact one and shows the wildcard's note", async () => {
    const both: Group = { ...docs, repos: ["northwind/storefront", "northwind/*"] };
    const { save } = renderApp({ groups: [both] });
    fireEvent.click(await screen.findByRole("button", { name: "Edit list" }));

    fireEvent.click(screen.getByRole("checkbox", { name: "Show Docs on northwind/storefront" }));

    await vi.waitFor(() => expect(save).toHaveBeenCalledWith([{ ...docs, repos: ["northwind/*"] }], []));
    const box = screen.getByRole<HTMLInputElement>("checkbox", { name: "Show Docs on northwind/storefront" });
    expect([box.checked, box.disabled]).toEqual([true, true]);
    expect(screen.getByText("linked by northwind/*, change it in Edit")).toBeTruthy();
  });

  it("toggles a group's exact owner/repo pattern from Edit list, and leaves a wildcard link to the edit view", async () => {
    const linkedByWildcard: Group = { ...frontend, repos: ["northwind/*"] };
    const linkedExactly: Group = { ...docs, repos: ["Northwind/Storefront", "northwind/docs"] };
    const { save } = renderApp({ groups: [payments, linkedByWildcard, linkedExactly] });

    fireEvent.click(await screen.findByRole("button", { name: "Edit list" }));
    fireEvent.click(screen.getByRole("checkbox", { name: "Show Payments on northwind/storefront" }));
    fireEvent.click(screen.getByRole("checkbox", { name: "Show Docs on northwind/storefront" }));

    const wildcard = screen.getByRole<HTMLInputElement>("checkbox", {
      name: "Show Frontend on northwind/storefront",
    });
    expect([wildcard.checked, wildcard.disabled]).toEqual([true, true]);
    expect(screen.getByText("linked by northwind/*, change it in Edit")).toBeTruthy();
    await vi.waitFor(() => expect(save).toHaveBeenCalledTimes(2));
    expect(save.mock.calls).toEqual([
      [[{ ...payments, repos: ["northwind/storefront"] }, linkedByWildcard, linkedExactly], []],
      [
        [
          { ...payments, repos: ["northwind/storefront"] },
          linkedByWildcard,
          { ...docs, repos: ["northwind/docs"] },
        ],
        [],
      ],
    ]);
  });
});

describe("App All groups", () => {
  it("narrows both sections by name as you type, ignoring letter case", async () => {
    renderApp({ groups: [payments, platform, web, oncall] });
    await section("All groups");

    fireEvent.change(screen.getByRole("searchbox", { name: "Filter groups" }), { target: { value: "PLAT" } });

    expect(await namesIn("This repository")).toEqual(["Platform"]);
    expect(await namesIn("All groups")).toEqual([]);
  });

  it("moves a group up past the shown row above it, keeping filtered-out groups in place", async () => {
    const { save } = renderApp({ groups: [payments, oncall, mobile, docs], pullRequest: null });
    await groupRow("Mobile");
    fireEvent.change(screen.getByRole("searchbox", { name: "Filter groups" }), { target: { value: "o" } });

    await openMenu("Mobile");
    chooseFromMenu("Move up");

    await vi.waitFor(() => expect(save).toHaveBeenCalledWith([payments, mobile, oncall, docs], []));
  });

  it("asks to confirm a delete inside the popup, and deletes only on Delete", async () => {
    const { save } = renderApp({ groups: [payments, docs] });

    await openMenu("Payments");
    chooseFromMenu("Delete…");
    fireEvent.click(
      within(screen.getByRole("dialog", { name: "Delete Payments?" })).getByRole("button", {
        name: "Cancel",
      }),
    );
    await openMenu("Payments");
    chooseFromMenu("Delete…");
    fireEvent.click(
      within(screen.getByRole("dialog", { name: "Delete Payments?" })).getByRole("button", {
        name: "Delete",
      }),
    );

    await vi.waitFor(() => expect(save).toHaveBeenCalledWith([docs], ["payments"]));
    expect(save).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole("listitem", { name: "Payments" })).toBeNull();
  });
});

describe("App away from a pull request", () => {
  it("shows the groups only, without ticks or send buttons, and says to open a pull request", async () => {
    renderApp({ groups: [payments, platform], pullRequest: null });

    const row = await groupRow("Payments");
    expect(screen.getByText("Open a pull request to request reviews.")).toBeTruthy();
    expect(within(row).queryByRole("checkbox")).toBeNull();
    expect(within(row).queryByRole("button", { name: "Request Payments" })).toBeNull();
    expect(screen.queryByRole("tab")).toBeNull();
    expect(await namesIn("Groups")).toEqual(["Payments", "Platform"]);
  });

  it("opens the export and import page from the settings button", async () => {
    const { openOptions } = renderApp({ groups: [payments], pullRequest: null });

    fireEvent.click(await screen.findByRole("button", { name: "Export or import groups" }));

    expect(openOptions).toHaveBeenCalledTimes(1);
  });
});
