import { act, cleanup, fireEvent, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { AppProps } from "./App";
import {
  chooseFromMenu,
  dataPlatform,
  frontend,
  groupRow,
  memoryArea,
  openMenu,
  outcome,
  payments,
  platform,
  renderApp,
  strip,
} from "./testing/renderApp";

afterEach(cleanup);

const deferred = <Value,>() => {
  let resolve: (value: Value) => void = () => undefined;
  const promise = new Promise<Value>((done) => {
    resolve = done;
  });
  return { promise, resolve };
};

const paymentsOutcome = {
  ok: true as const,
  outcome: outcome({
    added: ["maya-kowalski"],
    skippedReviewed: [
      { login: "priya-nair", reviewState: "commented" },
      { login: "sam-okafor", reviewState: "approved" },
    ],
  }),
};

describe("App group rows on a pull request", () => {
  it("gives each row one hint, its count, and a send button or On it", async () => {
    renderApp({ groups: [payments, frontend, dataPlatform, platform] });

    const paymentsRow = await groupRow("Payments");
    await within(paymentsRow).findByText("2 reviewed");
    expect(within(paymentsRow).getByTitle("3 members").textContent).toBe("3");
    expect(within(paymentsRow).getByRole("button", { name: "Request Payments" })).toBeTruthy();
    const frontendRow = await groupRow("Frontend");
    expect(within(frontendRow).getByText("On it")).toBeTruthy();
    expect(within(frontendRow).queryByRole("button", { name: "Request Frontend" })).toBeNull();
    expect(within(await groupRow("Data platform")).getByText("1 requested")).toBeTruthy();
    expect(within(await groupRow("Platform")).getByTitle("Asks 3 of 7").textContent).toBe("3/7");
  });

  it("requests one group with one write that re-requests nobody, and says what happened with Remove", async () => {
    const requestReview = vi.fn<AppProps["requestReview"]>().mockResolvedValue(paymentsOutcome);
    const { removeReviewers } = renderApp({ groups: [payments], requestReview });

    fireEvent.click(await screen.findByRole("button", { name: "Request Payments" }));

    expect((await strip()).textContent).toContain(
      "Requested maya-kowalski from Payments · skipped 2 who reviewed",
    );
    expect((await strip()).textContent).toContain(
      "Skipped who already reviewed: priya-nair (commented), sam-okafor (approved).",
    );
    expect(requestReview.mock.calls).toEqual([[["priya-nair", "sam-okafor", "maya-kowalski"], []]]);
    fireEvent.click(screen.getByRole("button", { name: "Remove" }));
    await vi.waitFor(async () => expect((await strip()).textContent).toContain("Removed maya-kowalski."));
    expect(removeReviewers).toHaveBeenCalledWith(["maya-kowalski"]);
  });

  it("says what happened on one headline line, with the details behind a closed disclosure", async () => {
    const requestReview = vi.fn<AppProps["requestReview"]>().mockResolvedValue(paymentsOutcome);
    renderApp({ groups: [payments], requestReview });

    fireEvent.click(await screen.findByRole("button", { name: "Request Payments" }));

    const message = await strip();
    const disclosure = message.querySelector("details");
    expect({
      headline: message.querySelector(".strip-headline")?.textContent,
      open: disclosure?.open,
      summary: disclosure?.querySelector("summary")?.textContent,
      details: disclosure?.querySelector(".strip-details")?.textContent,
      buttons: within(message)
        .getAllByRole("button")
        .map((button) => button.textContent || button.getAttribute("aria-label")),
    }).toEqual({
      headline: "Requested maya-kowalski from Payments · skipped 2 who reviewed",
      open: false,
      summary: "Details",
      details: "Skipped who already reviewed: priya-nair (commented), sam-okafor (approved).",
      buttons: ["Remove", "Dismiss"],
    });
  });

  it("shows a message with no details without a disclosure", async () => {
    const requestReview = vi
      .fn<AppProps["requestReview"]>()
      .mockResolvedValue({ ok: false, error: "Could not tell who already reviewed; nothing was sent." });
    renderApp({ groups: [payments], requestReview });

    fireEvent.click(await screen.findByRole("button", { name: "Request Payments" }));

    expect((await strip()).querySelector("details")).toBeNull();
  });

  it("shows a request's outcome and its Remove over a save notice, and the notice once the outcome is dismissed", async () => {
    const requestReview = vi.fn<AppProps["requestReview"]>().mockResolvedValue(paymentsOutcome);
    renderApp({ groups: [payments, frontend], requestReview, saveFailure: new Error("quota exceeded") });
    await openMenu("Payments");
    chooseFromMenu("Move down");
    await vi.waitFor(async () =>
      expect((await strip()).textContent).toContain("Groups could not be saved: quota exceeded"),
    );

    fireEvent.click(await screen.findByRole("button", { name: "Request Payments" }));

    await screen.findByRole("button", { name: "Remove" });
    expect((await strip()).querySelector(".strip-headline")?.textContent).toBe(
      "Requested maya-kowalski from Payments · skipped 2 who reviewed",
    );
    fireEvent.click(screen.getByRole("button", { name: "Dismiss" }));
    expect((await strip()).querySelector(".strip-headline")?.textContent).toBe(
      "Groups could not be saved: quota exceeded",
    );
  });

  it("picks an ask group's members by review load first, then sends them in one write", async () => {
    const requestReview = vi
      .fn<AppProps["requestReview"]>()
      .mockResolvedValue({ ok: true, outcome: outcome({ added: ["noor-haddad", "maya-kowalski"] }) });
    renderApp({
      groups: [platform],
      requestReview,
      openRequestCounts: { "maya-kowalski": 3, "noor-haddad": 0 },
    });

    fireEvent.click(await screen.findByRole("button", { name: "Request Platform" }));

    expect((await strip()).textContent).toContain("Requested noor-haddad, maya-kowalski from Platform");
    expect(requestReview.mock.calls).toEqual([[["noor-haddad", "maya-kowalski"], []]]);
  });

  it("shows the last outcome and its Remove again when the popup reopens on the same pull request only", async () => {
    const session = memoryArea().area;
    const requestReview = vi.fn<AppProps["requestReview"]>().mockResolvedValue(paymentsOutcome);
    const first = renderApp({ groups: [payments], requestReview, session });
    fireEvent.click(await screen.findByRole("button", { name: "Request Payments" }));
    await screen.findByRole("button", { name: "Remove" });
    first.unmount();

    const reopened = renderApp({ groups: [payments], session });

    expect((await strip()).textContent).toContain("Requested maya-kowalski from Payments");
    fireEvent.click(screen.getByRole("button", { name: "Remove" }));
    await vi.waitFor(() => expect(reopened.removeReviewers).toHaveBeenCalledWith(["maya-kowalski"]));
    reopened.unmount();
    renderApp({ groups: [payments], session, pullRequest: "northwind/storefront#483" });
    await groupRow("Payments");
    expect(screen.queryByRole("status")).toBeNull();
  });

  it("sends nothing when the popup closes while it is still picking, and shows nothing on reopen", async () => {
    const session = memoryArea().area;
    const lookup = deferred<Awaited<ReturnType<AppProps["lookUpGroup"]>>>();
    const requestReview = vi.fn<AppProps["requestReview"]>();
    const first = renderApp({
      groups: [platform],
      requestReview,
      session,
      lookUpGroup: () => lookup.promise,
    });
    fireEvent.click(await screen.findByRole("button", { name: "Request Platform" }));

    first.unmount();
    await act(async () => {
      lookup.resolve({ ok: true, author: null, members: [] });
      await lookup.promise;
    });
    renderApp({ groups: [platform], session });

    await groupRow("Platform");
    expect(requestReview).not.toHaveBeenCalled();
    expect(screen.queryByRole("status")).toBeNull();
  });

  it("says on reopen that the popup closed while a request was being sent", async () => {
    const session = memoryArea().area;
    const reply = deferred<Awaited<ReturnType<AppProps["requestReview"]>>>();
    const first = renderApp({ groups: [payments], requestReview: () => reply.promise, session });
    fireEvent.click(await screen.findByRole("button", { name: "Request Payments" }));
    await screen.findByText("Requesting from Payments…");

    first.unmount();
    renderApp({ groups: [payments], session });

    expect((await strip()).textContent).toContain("The popup closed while requesting from Payments");
    expect((await strip()).textContent).toContain(
      "Check the Reviewers box on the pull request for what was sent.",
    );
  });

  it("keeps the message until it is dismissed, also across a reopen", async () => {
    const session = memoryArea().area;
    const requestReview = vi.fn<AppProps["requestReview"]>().mockResolvedValue(paymentsOutcome);
    const first = renderApp({ groups: [payments], requestReview, session });
    fireEvent.click(await screen.findByRole("button", { name: "Request Payments" }));

    fireEvent.click(await screen.findByRole("button", { name: "Dismiss" }));
    first.unmount();
    renderApp({ groups: [payments], session });

    await groupRow("Payments");
    expect(screen.queryByRole("status")).toBeNull();
  });

  it("says why nothing was sent when the page cannot tell who already reviewed", async () => {
    const requestReview = vi
      .fn<AppProps["requestReview"]>()
      .mockResolvedValue({ ok: false, error: "Could not tell who already reviewed; nothing was sent." });
    renderApp({ groups: [payments], requestReview });

    fireEvent.click(await screen.findByRole("button", { name: "Request Payments" }));

    expect((await strip()).textContent).toContain("Could not tell who already reviewed; nothing was sent.");
    expect(screen.queryByRole("button", { name: "Remove" })).toBeNull();
  });
});
