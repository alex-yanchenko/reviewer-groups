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

const manyPeople = [
  "river-chen",
  "priya-nair",
  "sam-okafor",
  "maya-kowalski",
  "noor-haddad",
  "leo-martins",
  "tomas-marin",
  "ada-park",
  "jun-watanabe",
  "elena-rossi",
  "kofi-mensah",
  "ines-duarte",
];

const footerTicking = (people: string[]) => {
  const ticked: Selection = { groups: [], people };
  return (
    <SelectionFooter
      selection={ticked}
      plan={planSelection(ticked, { requested: [], reviewed: [] })}
      idleText="Tick people"
      firstRun={false}
      busy={false}
      locked={false}
      actions={actions}
    />
  );
};

describe("SelectionFooter name lists", () => {
  it("name everyone asked in two lines at most, and count the rest as +N more", () => {
    const { container } = render(footerTicking(manyPeople));

    const who = container.querySelector(".footer-who")?.textContent ?? "";

    expect(who).toMatch(/^river-chen, priya-nair, .+ \+\d+ more$/);
    expect(who.length).toBeLessThanOrEqual(100);
    expect(manyPeople.filter((login) => who.includes(login)).length).toBeLessThan(manyPeople.length);
  });

  it("show every name in place when +N more is pressed, and fold them again with Show less", () => {
    const { container } = render(footerTicking(manyPeople));
    const who = () => container.querySelector(".footer-who")?.textContent ?? "";

    fireEvent.click(screen.getByRole("button", { name: /^\+\d+ more$/ }));
    const expanded = who();
    fireEvent.click(screen.getByRole("button", { name: "Show less" }));

    expect([expanded, who()]).toEqual([`${manyPeople.join(", ")} Show less`, expect.stringMatching(/more$/)]);
  });

  it("name ticked groups in two lines at most, and count the rest as +N more", () => {
    const longNames = [
      "Storefront checkout and payments reviewers",
      "Platform infrastructure on-call rotation",
      "Mobile release captains for iOS and Android",
      "Design systems and accessibility review",
    ];
    const ticked: Selection = {
      groups: longNames.map((name, index) => ({ id: `group-${index}`, name, members: ["river-chen"] })),
      people: [],
    };
    const { container } = render(
      <SelectionFooter
        selection={ticked}
        plan={planSelection(ticked, { requested: [], reviewed: [] })}
        idleText="Tick groups"
        firstRun={false}
        busy={false}
        locked={false}
        actions={actions}
      />,
    );

    expect(container.querySelector(".footer-summary")?.textContent).toBe(
      "Storefront checkout and payments reviewers +3 more",
    );
  });

  it("keep every name in a re-request box's accessible name while its text shows two lines", () => {
    const everyoneReviewed: Selection = {
      groups: [{ id: "everyone", name: "Everyone", members: manyPeople }],
      people: [],
    };
    const reviewed = manyPeople.map((login) => ({ login, reviewState: "commented" as const }));
    const { container } = render(
      <SelectionFooter
        selection={everyoneReviewed}
        plan={planSelection(everyoneReviewed, { requested: [], reviewed })}
        idleText="Tick groups"
        firstRun={false}
        busy={false}
        locked={false}
        actions={actions}
      />,
    );

    const box = container.querySelector(".footer-box")?.textContent ?? "";

    expect(box).toMatch(/^Also re-request river-chen \(commented\), .+ \+\d+ more$/);
    expect(box.length).toBeLessThanOrEqual(90);
    expect(
      screen.getByRole("checkbox", {
        name: `Also re-request ${manyPeople.map((login) => `${login} (commented)`).join(", ")}`,
      }),
    ).toBeTruthy();
  });
});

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
