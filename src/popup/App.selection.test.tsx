import { cleanup, fireEvent, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { AppProps } from "./App";
import {
  docs,
  footer,
  frontend,
  groupBox,
  memoryArea,
  outcome,
  payments,
  platform,
  renderApp,
  strip,
  tickGroup,
} from "./testing/renderApp";

afterEach(cleanup);

const reRequestOthers = "Also re-request river-chen (changes requested), priya-nair (commented)";
const reRequestApprover = "Also re-request approver sam-okafor";

const box = (name: string) => screen.findByRole<HTMLInputElement>("checkbox", { name });

describe("App requesting several groups at once", () => {
  it("names everyone new once, names who already reviewed with boxes to re-request, approvers apart", async () => {
    renderApp({ groups: [frontend, payments] });

    await tickGroup("Frontend");
    await tickGroup("Payments");

    const selection = within(await footer());
    expect(await selection.findByRole("button", { name: "Request 1" })).toBeTruthy();
    expect(selection.getByText("Frontend + Payments")).toBeTruthy();
    expect(selection.getByText("maya-kowalski")).toBeTruthy();
    expect([(await box(reRequestOthers)).checked, (await box(reRequestApprover)).checked]).toEqual([
      false,
      false,
    ]);
  });

  it("re-requests only the reviewers whose box is ticked, in the same single write", async () => {
    const requestReview = vi.fn<AppProps["requestReview"]>().mockResolvedValue({
      ok: true,
      outcome: outcome({ added: ["river-chen", "priya-nair", "maya-kowalski"] }),
    });
    renderApp({ groups: [frontend, payments], requestReview });
    await tickGroup("Frontend");
    await tickGroup("Payments");

    fireEvent.click(await box(reRequestOthers));
    fireEvent.click(await screen.findByRole("button", { name: "Request 3" }));

    expect((await strip()).textContent).toContain(
      "Requested river-chen, priya-nair, maya-kowalski from Frontend + Payments",
    );
    expect(requestReview.mock.calls).toEqual([
      [
        ["river-chen", "priya-nair", "sam-okafor", "maya-kowalski"],
        ["river-chen", "priya-nair"],
      ],
    ]);
    expect(screen.queryByRole("checkbox", { name: groupBox("Payments"), checked: true })).toBeNull();
  });

  it("unticks the re-request boxes whenever the ticked groups change", async () => {
    renderApp({ groups: [frontend, payments, docs] });
    await tickGroup("Frontend");
    await tickGroup("Payments");
    fireEvent.click(await box(reRequestOthers));
    fireEvent.click(await box(reRequestApprover));
    expect([(await box(reRequestOthers)).checked, (await box(reRequestApprover)).checked]).toEqual([
      true,
      true,
    ]);

    await tickGroup("Docs");

    expect([(await box(reRequestOthers)).checked, (await box(reRequestApprover)).checked]).toEqual([
      false,
      false,
    ]);
  });

  it("says how many an ask group adds without naming who, and that re-requests come on top", async () => {
    renderApp({ groups: [platform] });

    await tickGroup("Platform");

    const selection = within(await footer());
    expect(await selection.findByText("+2 from Platform, picked by review load when sent")).toBeTruthy();
    expect(selection.getByText(/on top of the 3 Platform asks/)).toBeTruthy();
    expect(selection.getByRole("button", { name: "Request 2" })).toBeTruthy();
  });

  it("adds the people ticked on the People tab to the same request", async () => {
    const requestReview = vi
      .fn<AppProps["requestReview"]>()
      .mockResolvedValue({ ok: true, outcome: outcome({ added: ["maya-kowalski", "ada-park"] }) });
    renderApp({ groups: [payments], requestReview });
    await tickGroup("Payments");

    fireEvent.click(screen.getByRole("tab", { name: "People" }));
    fireEvent.click(await screen.findByRole("checkbox", { name: "ada-park" }));

    const selection = within(await footer());
    expect(await selection.findByText("maya-kowalski, ada-park")).toBeTruthy();
    expect(selection.getByText("1 group + 1 person")).toBeTruthy();
    fireEvent.click(selection.getByRole("button", { name: "Request 2" }));
    await strip();
    expect(requestReview.mock.calls).toEqual([
      [["priya-nair", "sam-okafor", "maya-kowalski", "ada-park"], []],
    ]);
  });

  it("re-requests a reviewed person ticked by name with no box, names them in the footer and counts them", async () => {
    const requestReview = vi
      .fn<AppProps["requestReview"]>()
      .mockResolvedValue({ ok: true, outcome: outcome({ added: ["priya-nair"] }) });
    renderApp({ groups: [payments], requestReview });

    fireEvent.click(await screen.findByRole("tab", { name: "People" }));
    fireEvent.click(await screen.findByRole("checkbox", { name: "priya-nair" }));

    const selection = within(await footer());
    expect(await selection.findByText(/re-requests priya-nair \(commented\)/)).toBeTruthy();
    expect(selection.queryAllByRole("checkbox")).toEqual([]);
    fireEvent.click(selection.getByRole("button", { name: "Request 1" }));
    await strip();
    expect(requestReview.mock.calls).toEqual([[["priya-nair"], ["priya-nair"]]]);
  });

  it("stops re-requesting a reviewed person once they are unticked", async () => {
    renderApp({ groups: [payments] });
    fireEvent.click(await screen.findByRole("tab", { name: "People" }));
    fireEvent.click(await screen.findByRole("checkbox", { name: "priya-nair" }));
    fireEvent.click(await screen.findByRole("checkbox", { name: "ada-park" }));
    expect(await within(await footer()).findByRole("button", { name: "Request 2" })).toBeTruthy();

    fireEvent.click(screen.getByRole("checkbox", { name: "priya-nair" }));

    const selection = within(await footer());
    expect(await selection.findByRole("button", { name: "Request 1" })).toBeTruthy();
    expect(selection.queryByText(/re-requests priya-nair/)).toBeNull();
  });

  it("re-requests a person ticked by name and in a ticked group once, and keeps them out of the boxes", async () => {
    const requestReview = vi
      .fn<AppProps["requestReview"]>()
      .mockResolvedValue({ ok: true, outcome: outcome({ added: ["maya-kowalski", "priya-nair"] }) });
    renderApp({ groups: [payments], requestReview });
    await tickGroup("Payments");
    expect(await box("Also re-request priya-nair (commented)")).toBeTruthy();
    fireEvent.click(screen.getByRole("tab", { name: "People" }));
    fireEvent.click(await screen.findByRole("checkbox", { name: "priya-nair" }));

    const selection = within(await footer());
    expect(await selection.findByRole("button", { name: "Request 2" })).toBeTruthy();
    expect(selection.getAllByRole("checkbox")).toHaveLength(1);
    expect(selection.getByRole("checkbox", { name: "Also re-request approver sam-okafor" })).toBeTruthy();
    fireEvent.click(selection.getByRole("button", { name: "Request 2" }));
    await strip();
    expect(requestReview.mock.calls).toEqual([
      [["priya-nair", "sam-okafor", "maya-kowalski"], ["priya-nair"]],
    ]);
  });

  it("does not re-request a reviewed member of a ticked group without its box", async () => {
    const requestReview = vi
      .fn<AppProps["requestReview"]>()
      .mockResolvedValue({ ok: true, outcome: outcome({ added: ["maya-kowalski"] }) });
    renderApp({ groups: [payments], requestReview });
    await tickGroup("Payments");

    fireEvent.click(await screen.findByRole("button", { name: "Request 1" }));
    await strip();

    expect(requestReview.mock.calls).toEqual([[["priya-nair", "sam-okafor", "maya-kowalski"], []]]);
  });

  it("keeps the ticks of this pull request when the popup reopens, and never brings them to another", async () => {
    const session = memoryArea().area;
    const first = renderApp({ groups: [payments, docs], session });
    await tickGroup("Docs");
    await footer();
    first.unmount();

    const reopened = renderApp({ groups: [payments, docs], session });
    expect(
      await screen.findByRole<HTMLInputElement>("checkbox", { name: groupBox("Docs"), checked: true }),
    ).toBeTruthy();
    reopened.unmount();
    renderApp({ groups: [payments, docs], session, pullRequest: "northwind/storefront#483" });

    expect((await screen.findByRole<HTMLInputElement>("checkbox", { name: groupBox("Docs") })).checked).toBe(
      false,
    );
  });

  it("unticks only the groups and people that were sent, keeping ticks made while the request was in flight", async () => {
    let answer: (reply: Awaited<ReturnType<AppProps["requestReview"]>>) => void = () => undefined;
    const reply = new Promise<Awaited<ReturnType<AppProps["requestReview"]>>>((done) => {
      answer = done;
    });
    renderApp({ groups: [payments, docs], requestReview: () => reply });
    await tickGroup("Docs");
    fireEvent.click(screen.getByRole("tab", { name: "People" }));
    fireEvent.click(await screen.findByRole("checkbox", { name: "tomas-marin" }));
    fireEvent.click(within(await footer()).getByRole("button", { name: "Request 3" }));

    fireEvent.click(screen.getByRole("checkbox", { name: "ada-park" }));
    fireEvent.click(screen.getByRole("tab", { name: "Groups" }));
    await tickGroup("Payments");
    answer({ ok: true, outcome: outcome({ added: ["maya-kowalski", "noor-haddad", "tomas-marin"] }) });
    await strip();

    const groupBoxes = ["Docs", "Payments"].map(
      (name) => screen.getByRole<HTMLInputElement>("checkbox", { name: groupBox(name) }).checked,
    );
    fireEvent.click(screen.getByRole("tab", { name: "People" }));
    const personBoxes = ["tomas-marin", "ada-park"].map(
      (login) => screen.getByRole<HTMLInputElement>("checkbox", { name: login }).checked,
    );
    expect([groupBoxes, personBoxes]).toEqual([
      [false, true],
      [false, true],
    ]);
  });

  it("clears every tick with Clear", async () => {
    renderApp({ groups: [payments, docs] });
    await tickGroup("Docs");

    fireEvent.click(await within(await footer()).findByRole("button", { name: "Clear" }));

    expect(screen.getByRole<HTMLInputElement>("checkbox", { name: groupBox("Docs") }).checked).toBe(false);
    expect(within(await footer()).getByText("Tick groups to request several at once")).toBeTruthy();
  });
});
