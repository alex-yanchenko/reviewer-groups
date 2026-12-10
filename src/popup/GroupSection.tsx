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

type FocusTarget = { menuButtonOfRow: string } | "section-link";

const controlFor = (section: HTMLElement, target: FocusTarget): HTMLElement | null => {
  if (target === "section-link") return section.querySelector<HTMLElement>(".section-head .link-button");
  const rows = Array.from(section.querySelectorAll<HTMLElement>("[data-group-id]"));
  return (
    rows
      .find((row) => row.dataset["groupId"] === target.menuButtonOfRow)
      ?.querySelector<HTMLElement>(".row-dots") ?? null
  );
};

const useFocusAfterNextRender = () => {
  const section = useRef<HTMLElement>(null);
  const pending = useRef<FocusTarget | null>(null);
  useEffect(() => {
    const target = pending.current;
    pending.current = null;
    if (target !== null && section.current !== null) controlFor(section.current, target)?.focus();
  });
  const focusAfterNextRender = (target: FocusTarget) => {
    pending.current = target;
  };
  return { section, focusAfterNextRender };
};

const neighbourOf = (shown: Group[], index: number): FocusTarget => {
  const neighbour = shown[index + 1] ?? shown[index - 1];
  return neighbour === undefined ? "section-link" : { menuButtonOfRow: neighbour.id };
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
  const { section: sectionElement, focusAfterNextRender } = useFocusAfterNextRender();
  useSectionDrops(section, (moved, target, edge) => onReorder(moveNextTo(order, moved, target, edge)));
  const moveAction = (group: Group, index: number, direction: MoveDirection) =>
    (direction === "up" ? index === 0 : index === shown.length - 1)
      ? null
      : () => {
          focusAfterNextRender({ menuButtonOfRow: group.id });
          setAnnouncement(`Moved ${group.name} to position ${positionAfterMove(index, direction)}`);
          onReorder(moveWithinShown(order, shownIds, group.id, direction));
        };

  return (
    <section className="section" aria-labelledby={headingId} ref={sectionElement}>
      <div className="section-head">
        <h2 id={headingId}>{title}</h2>
        <button type="button" className="link-button" onClick={link.onClick}>
          {link.label}
        </button>
      </div>
      <ul className="rows">
        {shown.map((group, index) => {
          const actions = handlers.actionsOf(group);
          return (
            <GroupRow
              key={group.id}
              group={group}
              section={section}
              directory={directory}
              canRequest={canRequest}
              state={handlers.stateOf(group)}
              actions={{
                ...actions,
                onMoveUp: moveAction(group, index, "up"),
                onMoveDown: moveAction(group, index, "down"),
                onDelete: () => {
                  focusAfterNextRender(neighbourOf(shown, index));
                  actions.onDelete();
                },
              }}
            />
          );
        })}
      </ul>
      {shown.length === 0 && <p className="section-empty">{emptyText}</p>}
      <div className="visually-hidden" aria-live="polite">
        {announcement}
      </div>
    </section>
  );
}
