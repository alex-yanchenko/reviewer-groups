import { cleanup, fireEvent, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { AppProps } from "./App";
import {
  candidate,
  docs,
  footer,
  frontend,
  groupBox,
  groupRow,
  onThePullRequest,
  outcome,
  payments,
  renderApp,
  strip,
  tickGroup,
} from "./testing/renderApp";

afterEach(cleanup);

const added = (logins: string[], overrides = {}) => ({
  ok: true as const,
  outcome: outcome({ added: logins, ...overrides }),
});

describe("App after a request", () => {
  it("raises the open count of the people requested and remembers when each was asked", async () => {
    const requestReview = vi.fn<AppProps["requestReview"]>().mockResolvedValue(added(["maya-kowalski"]));
    const { openRequests, recordAsked } = renderApp({
      groups: [payments],
      requestReview,
      openRequestCounts: { "maya-kowalski": 2 },
    });
    await openRequests.count("maya-kowalski");

    fireEvent.click(await screen.findByRole("button", { name: "Request Payments" }));

    await vi.waitFor(() => expect(openRequests.snapshot().counts["maya-kowalski"]).toBe(3));
    expect(recordAsked).toHaveBeenCalledWith(["maya-kowalski"]);
  });

  it("takes the count and the record of when they were asked back on Remove", async () => {
    const requestReview = vi.fn<AppProps["requestReview"]>().mockResolvedValue(added(["maya-kowalski"]));
    const { openRequests, restoreAsked } = renderApp({
      groups: [payments],
      requestReview,
      openRequestCounts: { "maya-kowalski": 2 },
      lastAskedBefore: { "maya-kowalski": 1_700_000_000_000 },
    });
    await openRequests.count("maya-kowalski");
    fireEvent.click(await screen.findByRole("button", { name: "Request Payments" }));

    fireEvent.click(await screen.findByRole("button", { name: "Remove" }));

    await vi.waitFor(() => expect(restoreAsked).toHaveBeenCalledWith({ "maya-kowalski": 1_700_000_000_000 }));
    expect(openRequests.snapshot().counts["maya-kowalski"]).toBe(2);
  });

  it("keeps Remove and says why when the removal fails", async () => {
    const requestReview = vi.fn<AppProps["requestReview"]>().mockResolvedValue(added(["maya-kowalski"]));
    renderApp({
      groups: [payments],
      requestReview,
      removeReviewers: () => Promise.resolve({ ok: false, error: "GitHub answered 500." }),
    });
    fireEvent.click(await screen.findByRole("button", { name: "Request Payments" }));

    fireEvent.click(await screen.findByRole("button", { name: "Remove" }));

    await vi.waitFor(async () => expect((await strip()).textContent).toContain("GitHub answered 500."));
    expect(screen.getByRole("button", { name: "Remove" })).toBeTruthy();
  });

  it("offers no Remove after a request that added nobody", async () => {
    const requestReview = vi
      .fn<AppProps["requestReview"]>()
      .mockResolvedValue(added([], { alreadyRequested: ["leo-martins"] }));
    renderApp({ groups: [docs], requestReview });

    fireEvent.click(await screen.findByRole("button", { name: "Request Docs" }));

    expect((await strip()).textContent).toContain("Nobody new to request from Docs");
    expect(screen.queryByRole("button", { name: "Remove" })).toBeNull();
  });

  it("locks every request button while a request runs", async () => {
    let finish: () => void = () => undefined;
    const requestReview = vi.fn<AppProps["requestReview"]>(
      () =>
        new Promise((resolve) => {
          finish = () => resolve(added(["maya-kowalski"]));
        }),
    );
    renderApp({ groups: [payments, docs], requestReview });
    await tickGroup("Docs");

    fireEvent.click(await screen.findByRole("button", { name: "Request Payments" }));

    await screen.findByText("Requesting from Payments…");
    expect(screen.getByRole<HTMLButtonElement>("button", { name: "Request Docs" }).disabled).toBe(true);
    expect(within(await footer()).getByRole<HTMLButtonElement>("button", { name: /^Request/ }).disabled).toBe(
      true,
    );
    finish();
    await vi.waitFor(() =>
      expect(screen.getByRole<HTMLButtonElement>("button", { name: "Request Docs" }).disabled).toBe(false),
    );
  });

  it("keeps the ticks when the request fails", async () => {
    const requestReview = vi
      .fn<AppProps["requestReview"]>()
      .mockResolvedValue({ ok: false, error: "GitHub answered 422." });
    renderApp({ groups: [payments, docs], requestReview });
    await tickGroup("Docs");

    fireEvent.click(await within(await footer()).findByRole("button", { name: "Request 2" }));

    expect((await strip()).textContent).toContain("GitHub answered 422.");
    expect(screen.getByRole<HTMLInputElement>("checkbox", { name: groupBox("Docs") }).checked).toBe(true);
  });

  it("reads the pull request again after a request, so the hints follow", async () => {
    const requestReview = vi.fn<AppProps["requestReview"]>().mockResolvedValue(added(["maya-kowalski"]));
    const { listReviewers } = renderApp({ groups: [payments, frontend], requestReview });
    await within(await groupRow("Payments")).findByText("2 reviewed");
    listReviewers.mockResolvedValue({
      ...onThePullRequest,
      candidates: [...onThePullRequest.candidates, candidate("maya-kowalski", { requested: true })],
    });

    fireEvent.click(screen.getByRole("button", { name: "Request Payments" }));

    expect(await within(await groupRow("Payments")).findByText("On it")).toBeTruthy();
  });

  it("marks members GitHub no longer has and remembers them as gone", async () => {
    const requestReview = vi
      .fn<AppProps["requestReview"]>()
      .mockResolvedValue(added(["maya-kowalski"], { gone: ["renamed-person"] }));
    const { saveDirectory } = renderApp({
      groups: [{ ...payments, members: [...payments.members, "renamed-person"] }],
      requestReview,
    });

    fireEvent.click(await screen.findByRole("button", { name: "Request Payments" }));

    expect((await strip()).textContent).toContain("No longer on GitHub: renamed-person.");
    expect(
      await within(await groupRow("Payments")).findByTitle("4 members, 1 no longer on GitHub"),
    ).toBeTruthy();
    expect(saveDirectory.mock.lastCall?.[0].gone).toEqual(["renamed-person"]);
  });

  it("says why the pull request could not be read, and still lets a group be sent", async () => {
    renderApp({
      groups: [payments],
      candidates: { ok: false, error: "Sign in to GitHub in this tab to request reviews." },
    });

    expect((await screen.findByRole("alert")).textContent).toBe(
      "Sign in to GitHub in this tab to request reviews.",
    );
    expect(screen.getByRole("button", { name: "Request Payments" })).toBeTruthy();
  });
});
