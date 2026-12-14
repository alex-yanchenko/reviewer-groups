import { describe, expect, it } from "vitest";
import { clampNameRuns, moreLabel, type NameRun } from "./nameList";

const run = (names: string[], overrides: Partial<NameRun> = {}): NameRun => ({
  before: "",
  names,
  after: "",
  separator: ", ",
  ...overrides,
});

const textOf = (runs: NameRun[]) =>
  runs.map(({ before, names, after, separator }) => `${before}${names.join(separator)}${after}`).join(" · ");

describe("clampNameRuns", () => {
  it("keeps every name when the text fits the budget", () => {
    const runs = [run(["river-chen", "priya-nair"]), run(["sam-okafor"], { after: " already requested" })];

    expect(clampNameRuns(runs, 80)).toEqual({ runs, hidden: 0 });
  });

  it("cuts at a whole name and counts the rest, leaving room for the +N more label", () => {
    const names = ["river-chen", "priya-nair", "sam-okafor", "maya-kowalski", "noor-haddad"];

    const clamped = clampNameRuns([run(names)], 40);

    expect(clamped.runs).toEqual([run(["river-chen", "priya-nair"])]);
    expect(clamped.hidden).toBe(3);
    expect(`${textOf(clamped.runs)} ${moreLabel(clamped.hidden)}`.length).toBeLessThanOrEqual(40);
  });

  it("counts every name of the runs after the cut, and drops those runs", () => {
    const clamped = clampNameRuns(
      [
        run(["river-chen", "priya-nair", "sam-okafor"]),
        run(["maya-kowalski", "noor-haddad"], { after: " already requested" }),
      ],
      36,
    );

    expect(clamped.runs).toEqual([run(["river-chen", "priya-nair"])]);
    expect(clamped.hidden).toBe(3);
  });

  it("keeps a run that is only words, such as Nobody new to add", () => {
    const nobody = run([], { before: "Nobody new to add" });

    expect(clampNameRuns([nobody, run(["leo-martins"], { after: " already requested" })], 60)).toEqual({
      runs: [nobody, run(["leo-martins"], { after: " already requested" })],
      hidden: 0,
    });
  });

  it("keeps the first name even when it alone is longer than the budget", () => {
    const names = ["Storefront checkout and payments reviewers", "Platform infrastructure on-call rotation"];

    expect(clampNameRuns([run(names, { separator: " + " })], 30)).toEqual({
      runs: [run(names.slice(0, 1), { separator: " + " })],
      hidden: 1,
    });
  });

  it("counts the run's words and separator toward the budget", () => {
    const clamped = clampNameRuns(
      [
        run(["the 2 Platform asks", "the 3 Payments asks"], {
          before: "Re-requests come on top of ",
          separator: " and ",
          after: ".",
        }),
      ],
      60,
    );

    expect(textOf(clamped.runs)).toBe("Re-requests come on top of the 2 Platform asks.");
    expect(clamped.hidden).toBe(1);
  });
});
