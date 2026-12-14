import { cleanup, fireEvent, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import * as z from "zod/mini";
import type { ListReviewersReply } from "../messages";
import { REVIEWER_LIST_CACHE_KEY } from "./reviewerListCache";
import {
  candidate,
  groupBox,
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

const HOUR_MS = 60 * 60 * 1000;

const persistedClientSchema = z.object({
  clientState: z.object({
    queries: z.array(
      z.looseObject({ queryKey: z.array(z.unknown()), state: z.looseObject({ dataUpdatedAt: z.number() }) }),
    ),
  }),
});

const readCache = (stored: Record<string, unknown>) =>
  persistedClientSchema.parse(JSON.parse(String(stored[REVIEWER_LIST_CACHE_KEY])));

const cachedKeys = (stored: Record<string, unknown>) =>
  readCache(stored).clientState.queries.map(({ queryKey }) => queryKey);

const agedBy = (blob: unknown, ageMs: number): string => {
  const client: unknown = JSON.parse(String(blob));
  const { clientState } = persistedClientSchema.parse(client);
  const aged = clientState.queries.map((query) => ({
    ...query,
    state: { ...query.state, dataUpdatedAt: query.state.dataUpdatedAt - ageMs },
  }));
  return JSON.stringify({
    ...z.looseObject({}).parse(client),
    clientState: { ...clientState, queries: aged },
  });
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
    await vi.waitFor(() => expect(stored[REVIEWER_LIST_CACHE_KEY]).toBeDefined());
    const beforeSearch = stored[REVIEWER_LIST_CACHE_KEY];
    fireEvent.change(await screen.findByRole("searchbox", { name: "Search people" }), {
      target: { value: "tom" },
    });
    await screen.findByRole("checkbox", { name: "tomas-marin" });
    await vi.waitFor(() => expect(stored[REVIEWER_LIST_CACHE_KEY]).not.toBe(beforeSearch));

    expect(cachedKeys(stored)).toEqual([["reviewer-list", PULL_REQUEST, ""]]);
  });

  it("does not restore a pull request's statuses read more than 4 hours ago", async () => {
    const { area, stored } = await firstOpenCaches();
    stored[REVIEWER_LIST_CACHE_KEY] = agedBy(stored[REVIEWER_LIST_CACHE_KEY], 5 * HOUR_MS);
    const refresh = deferred<ListReviewersReply>();

    renderApp({ groups: [payments], session: area, listing: () => refresh.promise });

    const row = await groupRow("Payments");
    expect([within(row).queryByText("2 reviewed"), screen.queryByText("Updating…")]).toEqual([null, null]);
  });

  it("plans a request as if nothing were known while the cached statuses are being refreshed", async () => {
    const { area } = await firstOpenCaches();
    const refresh = deferred<ListReviewersReply>();
    renderApp({ groups: [payments], session: area, listing: () => refresh.promise });
    await screen.findByText("Updating…");

    fireEvent.click(screen.getByRole("checkbox", { name: groupBox("Payments") }));
    const whileUpdating = [
      (await screen.findByRole("button", { name: /^Request \d+$/ })).textContent,
      screen.queryAllByRole("checkbox", { name: /Also re-request/ }).length,
    ];
    refresh.resolve(onThePullRequest);

    expect(await screen.findByRole("button", { name: "Request 1" })).toBeTruthy();
    expect(whileUpdating).toEqual(["Request 3", 0]);
  });

  it("keeps the live region for the Updating cue in the header whether or not it is updating", async () => {
    renderApp({ groups: [payments] });
    await within(await groupRow("Payments")).findByText("2 reviewed");

    const region = document.querySelector("header [aria-live='polite']");

    expect(region?.textContent).toBe("");
  });
});
