import { cleanup, fireEvent, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { ListReviewersReply } from "../messages";
import { REVIEWER_LIST_CACHE_KEY } from "./reviewerListCache";
import {
  candidate,
  groupRow,
  memoryArea,
  onThePullRequest,
  payments,
  PULL_REQUEST,
  renderApp,
} from "./testing/renderApp";

afterEach(cleanup);

const NOTE = "Could not refresh; showing what GitHub said earlier";

const deferred = <Value,>() => {
  let resolve: (value: Value) => void = () => undefined;
  const promise = new Promise<Value>((done) => {
    resolve = done;
  });
  return { promise, resolve };
};

const firstOpenCaches = async () => {
  const { area, stored } = memoryArea();
  const first = renderApp({ groups: [payments], session: area });
  await within(await groupRow("Payments")).findByText("2 reviewed");
  await vi.waitFor(() => expect(stored[REVIEWER_LIST_CACHE_KEY]).toBeDefined());
  first.unmount();
  cleanup();
  return { area, stored };
};

const onlyPriyaReviewed: ListReviewersReply = {
  ok: true,
  candidates: [candidate("priya-nair", { reviewState: "commented" })],
  reviewed: [{ login: "priya-nair", reviewState: "commented", requested: false }],
};

describe("App cached reviewer statuses", () => {
  it("shows the hints the last open read before the list call resolves", async () => {
    const { area } = await firstOpenCaches();
    const listing = deferred<ListReviewersReply>();

    renderApp({ groups: [payments], session: area, listing: () => listing.promise });

    expect(await within(await groupRow("Payments")).findByText("2 reviewed")).toBeTruthy();
  });

  it("says Updating only while refreshing over cached statuses", async () => {
    const empty = deferred<ListReviewersReply>();
    const nothingCached = renderApp({ groups: [payments], listing: () => empty.promise });
    await groupRow("Payments");
    expect(screen.queryByText("Updating…")).toBeNull();
    nothingCached.unmount();
    cleanup();

    const cached = await firstOpenCaches();
    const refresh = deferred<ListReviewersReply>();
    renderApp({ groups: [payments], session: cached.area, listing: () => refresh.promise });
    expect(await screen.findByText("Updating…")).toBeTruthy();

    refresh.resolve(onThePullRequest);

    await vi.waitFor(() => expect(screen.queryByText("Updating…")).toBeNull());
  });

  it("replaces the cached hints with the fresh ones in place", async () => {
    const { area } = await firstOpenCaches();
    const refresh = deferred<ListReviewersReply>();
    renderApp({ groups: [payments], session: area, listing: () => refresh.promise });
    const row = await groupRow("Payments");
    await within(row).findByText("2 reviewed");

    refresh.resolve(onlyPriyaReviewed);

    expect(await within(row).findByText("1 reviewed")).toBeTruthy();
    expect(within(row).queryByText("2 reviewed")).toBeNull();
  });

  it("keeps the cached hints and says so when the refresh fails", async () => {
    const { area } = await firstOpenCaches();

    renderApp({
      groups: [payments],
      session: area,
      listing: () => Promise.resolve({ ok: false, error: "GitHub did not answer." }),
    });

    expect(await screen.findByText(NOTE)).toBeTruthy();
    expect(within(await groupRow("Payments")).getByText("2 reviewed")).toBeTruthy();
    expect(screen.queryByText("Updating…")).toBeNull();
  });

  it("never shows one pull request's cached statuses on another", async () => {
    const { area } = await firstOpenCaches();
    const other = deferred<ListReviewersReply>();

    renderApp({
      groups: [payments],
      session: area,
      pullRequest: "northwind/storefront#999",
      listing: () => other.promise,
    });

    const row = await groupRow("Payments");
    expect(within(row).queryByText("2 reviewed")).toBeNull();
    expect(screen.queryByText("Updating…")).toBeNull();
  });

  it("does not cache a typed search", async () => {
    const { area, stored } = memoryArea();
    renderApp({
      groups: [payments],
      session: area,
      searches: { tom: [candidate("tomas-marin", { description: "Tomas Marin" })] },
    });
    fireEvent.click(await screen.findByRole("tab", { name: "People" }));
    fireEvent.change(await screen.findByRole("searchbox", { name: "Search people" }), {
      target: { value: "tom" },
    });
    await screen.findByRole("checkbox", { name: "tomas-marin" });
    await vi.waitFor(() => expect(stored[REVIEWER_LIST_CACHE_KEY]).toBeDefined());

    const cache = JSON.parse(String(stored[REVIEWER_LIST_CACHE_KEY])) as {
      clientState: { queries: { queryKey: unknown[] }[] };
    };

    expect(cache.clientState.queries.map(({ queryKey }) => queryKey)).toEqual([
      ["reviewer-list", PULL_REQUEST, ""],
    ]);
  });
});
