import { attachClosestEdge } from "@atlaskit/pragmatic-drag-and-drop-hitbox/closest-edge/attach-closest-edge";
import type { Edge } from "@atlaskit/pragmatic-drag-and-drop-hitbox/types";
import { act, cleanup, fireEvent, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  docs,
  groupRow,
  mobile,
  namesIn,
  oncall,
  payments,
  platform,
  renderApp,
  web,
} from "./testing/renderApp";

interface Monitor {
  canMonitor: (args: { source: { data: Record<string, unknown> } }) => boolean;
  onDrop: (args: {
    source: { data: Record<string, unknown> };
    location: { current: { dropTargets: { data: Record<string | symbol, unknown> }[] } };
  }) => void;
}

const monitors = vi.hoisted((): Monitor[] => []);

vi.mock("@atlaskit/pragmatic-drag-and-drop/element/adapter", async (importOriginal) => {
  const adapter = await importOriginal<typeof import("@atlaskit/pragmatic-drag-and-drop/element/adapter")>();
  return {
    ...adapter,
    monitorForElements: (args: Parameters<typeof adapter.monitorForElements>[0]) => {
      const monitor = args as unknown as Monitor;
      monitors.push(monitor);
      const stop = adapter.monitorForElements(args);
      return () => {
        monitors.splice(monitors.indexOf(monitor), 1);
        stop();
      };
    },
  };
});

afterEach(() => {
  cleanup();
});

const targetOnEdge = (groupId: string, section: string, edge: Edge) => {
  const element = document.createElement("li");
  element.getBoundingClientRect = () => new DOMRect(0, 0, 300, 36);
  const input = { clientX: 10, clientY: edge === "top" ? 2 : 34 };
  return {
    data: attachClosestEdge(
      { groupId, section },
      { element, input: input as never, allowedEdges: ["top", "bottom"] },
    ),
  };
};

const dropOn = (moved: string, target: string, edge: Edge, section: string) => {
  const source = { data: { groupId: moved, section } };
  const [monitor] = monitors.filter((candidate) => candidate.canMonitor({ source }));
  if (monitor === undefined) throw new Error(`nothing monitors the ${section} section`);
  act(() =>
    monitor.onDrop({ source, location: { current: { dropTargets: [targetOnEdge(target, section, edge)] } } }),
  );
};

describe("App drag and drop", () => {
  it("saves All groups in the new order after a drop below another row", async () => {
    const { save } = renderApp({ groups: [payments, docs, mobile], pullRequest: null });
    await groupRow("Payments");

    dropOn("payments", "mobile", "bottom", "all");

    await vi.waitFor(() => expect(save).toHaveBeenCalledWith([docs, mobile, payments], []));
    expect(await namesIn("Groups")).toEqual(["Docs", "Mobile", "Payments"]);
  });

  it("moves the dragged group among the shown rows while groups the filter hides keep their places", async () => {
    const { save } = renderApp({ groups: [oncall, payments, mobile, docs], pullRequest: null });
    await groupRow("Payments");
    fireEvent.change(screen.getByRole("searchbox", { name: "Filter groups" }), { target: { value: "o" } });

    dropOn("docs", "oncall", "top", "all");

    await vi.waitFor(() => expect(save).toHaveBeenCalledWith([docs, oncall, payments, mobile], []));
    expect(await namesIn("Groups")).toEqual(["Docs", "On call this week", "Mobile"]);
  });

  it("saves This repository's own order, not the groups' order, after a drop in that section", async () => {
    const { save, saveRepoOrder } = renderApp({ groups: [payments, platform, web] });
    await groupRow("Platform");

    dropOn("web", "platform", "top", "repository");

    await vi.waitFor(() =>
      expect(saveRepoOrder).toHaveBeenCalledWith("northwind/storefront", ["web", "platform"]),
    );
    expect(save).not.toHaveBeenCalled();
  });

  it("ignores a drop from another section", async () => {
    const { save, saveRepoOrder } = renderApp({ groups: [payments, platform, web] });
    await groupRow("Platform");

    const source = { data: { groupId: "payments", section: "other" } };

    expect(monitors.filter((candidate) => candidate.canMonitor({ source }))).toEqual([]);
    expect([save.mock.calls, saveRepoOrder.mock.calls]).toEqual([[], []]);
  });
});
