import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { planSelection, type Selection } from "./requestPlan";
import { SelectionFooter } from "./SelectionFooter";
import { frontend } from "./testing/renderApp";

afterEach(cleanup);

const selection: Selection = { groups: [frontend], people: [] };

const actions = { onClear: () => undefined, onRequest: () => undefined, onSaveAsGroup: null };

const footerFor = (reviewed: { login: string; reviewState: "changesRequested" | "commented" }[]) => (
  <SelectionFooter
    selection={selection}
    plan={planSelection(selection, { requested: [], reviewed })}
    idleText="Tick groups"
    firstRun={false}
    busy={false}
    locked={false}
    actions={actions}
  />
);

describe("SelectionFooter re-request boxes", () => {
  it("untick when the set of people who reviewed changes while the selection stays the same", () => {
    const { rerender } = render(footerFor([{ login: "river-chen", reviewState: "changesRequested" }]));
    fireEvent.click(screen.getByRole("checkbox", { name: "Also re-request river-chen (changes requested)" }));
    const ticked = screen.getByRole<HTMLInputElement>("checkbox", {
      name: "Also re-request river-chen (changes requested)",
    }).checked;

    rerender(
      footerFor([
        { login: "river-chen", reviewState: "changesRequested" },
        { login: "priya-nair", reviewState: "commented" },
      ]),
    );

    expect([
      ticked,
      screen.getByRole<HTMLInputElement>("checkbox", {
        name: "Also re-request river-chen (changes requested), priya-nair (commented)",
      }).checked,
    ]).toEqual([true, false]);
  });
});
