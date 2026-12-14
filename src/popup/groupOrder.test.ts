import { describe, expect, it } from "vitest";
import { moveNextTo, moveWithinShown } from "./groupOrder";

const order = ["platform", "web", "frontend", "payments", "mobile"];

describe("moveNextTo", () => {
  it("puts the moved id right before the target and leaves every other id where it was", () => {
    expect(moveNextTo(order, "mobile", "frontend", "before")).toEqual([
      "platform",
      "web",
      "mobile",
      "frontend",
      "payments",
    ]);
  });

  it("puts the moved id right after the target", () => {
    expect(moveNextTo(order, "platform", "frontend", "after")).toEqual([
      "web",
      "frontend",
      "platform",
      "payments",
      "mobile",
    ]);
  });

  it("keeps the order when the target is the moved id or either id is unknown", () => {
    expect([
      moveNextTo(order, "web", "web", "after"),
      moveNextTo(order, "docs", "web", "after"),
      moveNextTo(order, "web", "docs", "before"),
    ]).toEqual([order, order, order]);
  });
});

describe("moveWithinShown", () => {
  const shown = ["platform", "frontend", "mobile"];

  it("moves up past the shown row above, keeping hidden ids in their relative places", () => {
    expect(moveWithinShown(order, shown, "mobile", "up")).toEqual([
      "platform",
      "web",
      "mobile",
      "frontend",
      "payments",
    ]);
  });

  it("moves down past the shown row below", () => {
    expect(moveWithinShown(order, shown, "frontend", "down")).toEqual([
      "platform",
      "web",
      "payments",
      "mobile",
      "frontend",
    ]);
  });

  it("leaves the first shown row where it is when moved up, and the last when moved down", () => {
    expect([
      moveWithinShown(order, shown, "platform", "up"),
      moveWithinShown(order, shown, "mobile", "down"),
    ]).toEqual([order, order]);
  });
});
