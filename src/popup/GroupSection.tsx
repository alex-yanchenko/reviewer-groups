import { useEffect, useId, useRef, useState } from "react";
import type { Group } from "../groups/group";
import type { Directory } from "./directory";
import { moveNextTo, moveWithinShown, type MoveDirection } from "./groupOrder";
import { GroupRow, type RowActions, type RowState } from "./GroupRow";
import { useSectionDrops } from "./useSortableRows";

export interface SectionLink {
  label: string;
  onClick: () => void;
}

export interface GroupRowHandlers {
  stateOf: (group: Group) => RowState;
  actionsOf: (group: Group) => Omit<RowActions, "onMoveUp" | "onMoveDown">;
}

const positionAfterMove = (index: number, direction: MoveDirection) =>
  direction === "up" ? index : index + 2;

const useMenuButtonFocusAfterReorder = (shownIds: string[]) => {
  const list = useRef<HTMLUListElement>(null);
  const movedId = useRef<string | null>(null);
  const order = shownIds.join("\n");
  useEffect(() => {
    const id = movedId.current;
    if (id === null) return;
    movedId.current = null;
    const rows = Array.from(list.current?.querySelectorAll<HTMLElement>("[data-group-id]") ?? []);
    rows
      .find((row) => row.dataset["groupId"] === id)
      ?.querySelector<HTMLElement>(".row-dots")
      ?.focus();
  }, [order]);
  const focusAfterReorder = (id: string) => {
    movedId.current = id;
  };
  return { list, focusAfterReorder };
};

export function GroupSection({
  title,
  link,
  section,
  order,
  shown,
  emptyText,
  directory,
  canRequest,
  handlers,
  onReorder,
}: {
  title: string;
  link: SectionLink;
  section: string;
  order: string[];
  shown: Group[];
  emptyText: string;
  directory: Directory;
  canRequest: boolean;
  handlers: GroupRowHandlers;
  onReorder: (order: string[]) => void;
}) {
  const headingId = useId();
  const [announcement, setAnnouncement] = useState("");
  const shownIds = shown.map((group) => group.id);
  const { list, focusAfterReorder } = useMenuButtonFocusAfterReorder(shownIds);
  useSectionDrops(section, (moved, target, edge) => onReorder(moveNextTo(order, moved, target, edge)));
  const moveAction = (group: Group, index: number, direction: MoveDirection) =>
    (direction === "up" ? index === 0 : index === shown.length - 1)
      ? null
      : () => {
          focusAfterReorder(group.id);
          setAnnouncement(`Moved ${group.name} to position ${positionAfterMove(index, direction)}`);
          onReorder(moveWithinShown(order, shownIds, group.id, direction));
        };

  return (
    <section className="section" aria-labelledby={headingId}>
      <div className="section-head">
        <h2 id={headingId}>{title}</h2>
        <button type="button" className="link-button" onClick={link.onClick}>
          {link.label}
        </button>
      </div>
      <ul className="rows" ref={list}>
        {shown.map((group, index) => (
          <GroupRow
            key={group.id}
            group={group}
            section={section}
            directory={directory}
            canRequest={canRequest}
            state={handlers.stateOf(group)}
            actions={{
              ...handlers.actionsOf(group),
              onMoveUp: moveAction(group, index, "up"),
              onMoveDown: moveAction(group, index, "down"),
            }}
          />
        ))}
      </ul>
      {shown.length === 0 && <p className="section-empty">{emptyText}</p>}
      <div className="visually-hidden" aria-live="polite">
        {announcement}
      </div>
    </section>
  );
}
