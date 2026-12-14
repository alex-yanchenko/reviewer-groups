import { cleanup, fireEvent, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { CountOpenRequestsReply } from "../messages";
import { candidate, memoryArea, payments, PULL_REQUEST, renderApp } from "./testing/renderApp";

afterEach(cleanup);

const personRow = (login: string) => screen.findByRole("listitem", { name: login });

const openPeople = async () => fireEvent.click(await screen.findByRole("tab", { name: "People" }));

describe("App People tab", () => {
  it("shows a review as a dot and one word, a request as requested, and open counts only above zero", async () => {
    renderApp({ groups: [payments], openRequestCounts: { "maya-kowalski": 3, "noor-haddad": 0 } });
    await openPeople();

    expect(within(await personRow("priya-nair")).getByText("commented")).toBeTruthy();
    expect(within(await personRow("river-chen")).getByText("changes requested")).toBeTruthy();
    expect(within(await personRow("leo-martins")).getByText("requested")).toBeTruthy();
    await vi.waitFor(async () =>
      expect(within(await personRow("maya-kowalski")).getByText("3 open")).toBeTruthy(),
    );
    expect(within(await personRow("noor-haddad")).queryByText(/open/)).toBeNull();
    expect(within(await personRow("northwind/frontend")).getByText("team")).toBeTruthy();
  });

  it("asks GitHub for the open counts of at most ten of the people shown, never teams, and only on this tab", async () => {
    const many = Array.from({ length: 12 }, (_, index) => candidate(`reviewer-${index}`));
    const { countInTab } = renderApp({
      groups: [payments],
      candidates: { ok: true, candidates: [candidate("northwind/frontend"), ...many], reviewed: [] },
    });
    await screen.findByRole("listitem", { name: "Payments" });
    expect(countInTab).not.toHaveBeenCalled();

    await openPeople();

    await vi.waitFor(() => expect(countInTab).toHaveBeenCalledTimes(10));
    expect(countInTab.mock.calls.map(([login]) => login)).toEqual(
      many.slice(0, 10).map(({ login }) => login),
    );
  });

  it("says counts are paused once GitHub limits searches", async () => {
    const countReply = vi
      .fn<(login: string) => Promise<CountOpenRequestsReply>>()
      .mockResolvedValue({ ok: false, error: "GitHub is limiting searches; counts paused.", limited: true });
    renderApp({ groups: [payments], countReply });
    await openPeople();

    expect(await screen.findByText("GitHub is limiting searches; counts paused.")).toBeTruthy();
  });

  it("searches everyone who can review, keeping people ticked earlier at the top", async () => {
    renderApp({
      groups: [payments],
      candidates: { ok: true, candidates: [candidate("ada-park"), candidate("leo-martins")], reviewed: [] },
      searches: { tom: [candidate("tomas-marin", { description: "Tomas Marin" })] },
    });
    await openPeople();
    fireEvent.click(await screen.findByRole("checkbox", { name: "ada-park" }));

    fireEvent.change(screen.getByRole("searchbox", { name: "Search people" }), { target: { value: "tom" } });

    await screen.findByRole("checkbox", { name: "tomas-marin" });
    expect(
      within(screen.getByRole("list", { name: "People" }))
        .getAllByRole("listitem")
        .map((row) => row.getAttribute("aria-label")),
    ).toEqual(["ada-park", "tomas-marin"]);
  });

  it("marks people GitHub will not take, does not let them be ticked, and marks logins no longer on GitHub", async () => {
    renderApp({
      groups: [payments],
      candidates: { ok: true, candidates: [candidate("tomas-marin", { available: false })], reviewed: [] },
      directory: { people: {}, gone: ["renamed-person"] },
      session: memoryArea({
        [`ticks:${PULL_REQUEST}`]: { groups: [], people: ["renamed-person"], seeded: false },
      }).area,
    });
    await openPeople();

    const away = await personRow("tomas-marin");
    expect(within(away).getByText("unavailable")).toBeTruthy();
    expect(within(away).getByRole<HTMLInputElement>("checkbox").disabled).toBe(true);
    expect(within(await personRow("renamed-person")).getByText("not on GitHub")).toBeTruthy();
  });

  it("says when nobody matches, and keeps the people listed with the reason when a search fails", async () => {
    const { listReviewers } = renderApp({ groups: [payments] });
    await openPeople();
    await screen.findByRole("checkbox", { name: "ada-park" });

    fireEvent.change(screen.getByRole("searchbox", { name: "Search people" }), { target: { value: "zed" } });
    expect(await screen.findByText("Nobody matches “zed”.")).toBeTruthy();
    listReviewers.mockResolvedValue({ ok: false, error: "GitHub answered 502." });
    fireEvent.change(screen.getByRole("searchbox", { name: "Search people" }), { target: { value: "zeb" } });

    expect((await screen.findByRole("alert")).textContent).toBe("GitHub answered 502.");
  });

  it("remembers the last tab used and opens on it next time", async () => {
    const { saveLastTab, unmount } = renderApp({ groups: [payments] });
    await openPeople();
    expect(saveLastTab).toHaveBeenCalledWith("people");
    unmount();

    renderApp({ groups: [payments], lastTab: "people" });

    await vi.waitFor(() =>
      expect(screen.getByRole("tab", { name: "People" }).getAttribute("aria-selected")).toBe("true"),
    );
    expect(await screen.findByRole("searchbox", { name: "Search people" })).toBeTruthy();
  });
});
