import { useId } from "react";
import type { Group } from "../groups/group";
import type { Directory } from "./directory";
import { moveNextTo, moveWithinShown } from "./groupOrder";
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
  const shownIds = shown.map((group) => group.id);
  useSectionDrops(section, (moved, target, edge) => onReorder(moveNextTo(order, moved, target, edge)));
  const moveAction = (id: string, index: number, direction: "up" | "down") =>
    (direction === "up" ? index === 0 : index === shown.length - 1)
      ? null
      : () => onReorder(moveWithinShown(order, shownIds, id, direction));

  return (
    <section className="section" aria-labelledby={headingId}>
      <div className="section-head">
        <h2 id={headingId}>{title}</h2>
        <button type="button" className="link-button" onClick={link.onClick}>
          {link.label}
        </button>
      </div>
      <ul className="rows">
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
              onMoveUp: moveAction(group.id, index, "up"),
              onMoveDown: moveAction(group.id, index, "down"),
            }}
          />
        ))}
      </ul>
      {shown.length === 0 && <p className="section-empty">{emptyText}</p>}
    </section>
  );
}
