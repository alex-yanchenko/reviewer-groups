import { autoScrollForElements } from "@atlaskit/pragmatic-drag-and-drop-auto-scroll/element";
import { attachClosestEdge } from "@atlaskit/pragmatic-drag-and-drop-hitbox/closest-edge/attach-closest-edge";
import { extractClosestEdge } from "@atlaskit/pragmatic-drag-and-drop-hitbox/closest-edge/extract-closest-edge";
import type { Edge } from "@atlaskit/pragmatic-drag-and-drop-hitbox/types";
import { combine } from "@atlaskit/pragmatic-drag-and-drop/combine";
import {
  draggable,
  dropTargetForElements,
  monitorForElements,
} from "@atlaskit/pragmatic-drag-and-drop/element/adapter";
import { useEffect, useRef, useState, type RefObject } from "react";
import * as z from "zod/mini";
import type { DropEdge } from "./groupOrder";

const rowDataSchema = z.object({ groupId: z.string(), section: z.string() });

const isInSection = (data: Record<string | symbol, unknown>, section: string): boolean => {
  const row = rowDataSchema.safeParse(data);
  return row.success && row.data.section === section;
};

export const useSortableRow = ({
  groupId,
  section,
  enabled,
}: {
  groupId: string;
  section: string;
  enabled: boolean;
}) => {
  const rowRef = useRef<HTMLLIElement>(null);
  const handleRef = useRef<HTMLSpanElement>(null);
  const [dragging, setDragging] = useState(false);
  const [dropEdge, setDropEdge] = useState<Edge | null>(null);

  useEffect(() => {
    const row = rowRef.current;
    const handle = handleRef.current;
    if (!enabled || row === null || handle === null) return undefined;
    const data = { groupId, section };
    return combine(
      draggable({
        element: row,
        dragHandle: handle,
        getInitialData: () => data,
        onDragStart: () => setDragging(true),
        onDrop: () => setDragging(false),
      }),
      dropTargetForElements({
        element: row,
        canDrop: ({ source }) => source.element !== row && isInSection(source.data, section),
        getData: ({ input, element }) =>
          attachClosestEdge(data, { input, element, allowedEdges: ["top", "bottom"] }),
        onDrag: ({ self }) => setDropEdge(extractClosestEdge(self.data)),
        onDragLeave: () => setDropEdge(null),
        onDrop: () => setDropEdge(null),
      }),
    );
  }, [groupId, section, enabled]);

  return { rowRef, handleRef, dragging, dropEdge };
};

export const useSectionDrops = (
  section: string,
  onDrop: (moved: string, target: string, edge: DropEdge) => void,
): void => {
  const latestOnDrop = useRef(onDrop);
  useEffect(() => {
    latestOnDrop.current = onDrop;
  }, [onDrop]);

  useEffect(
    () =>
      monitorForElements({
        canMonitor: ({ source }) => isInSection(source.data, section),
        onDrop: ({ source, location }) => {
          const [target] = location.current.dropTargets;
          const moved = rowDataSchema.safeParse(source.data);
          const over = rowDataSchema.safeParse(target?.data);
          const edge = target === undefined ? null : extractClosestEdge(target.data);
          if (!moved.success || !over.success || edge === null) return;
          latestOnDrop.current(moved.data.groupId, over.data.groupId, edge === "top" ? "before" : "after");
        },
      }),
    [section],
  );
};

export const useAutoScroll = (scrollArea: RefObject<HTMLElement | null>): void => {
  useEffect(() => {
    const element = scrollArea.current;
    return element === null ? undefined : autoScrollForElements({ element });
  }, [scrollArea]);
};
