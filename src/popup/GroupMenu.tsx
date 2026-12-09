import { useEffect, useRef, useState } from "react";
import { ConfirmDelete } from "./ConfirmDelete";
import { DotsIcon } from "./icons";

export interface GroupMenuActions {
  onEdit: () => void;
  onMoveUp: (() => void) | null;
  onMoveDown: (() => void) | null;
  onDelete: () => void;
}

type MenuState = "closed" | "open" | "confirming";

const useClosingOutside = (state: MenuState, setState: (state: MenuState) => void) => {
  const container = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (state === "closed") return undefined;
    const closeOutside = (event: MouseEvent) => {
      if (event.target instanceof Node && !container.current?.contains(event.target)) setState("closed");
    };
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") setState("closed");
    };
    document.addEventListener("mousedown", closeOutside);
    document.addEventListener("keydown", closeOnEscape);
    return () => {
      document.removeEventListener("mousedown", closeOutside);
      document.removeEventListener("keydown", closeOnEscape);
    };
  }, [state, setState]);
  return container;
};

function MenuItem({
  label,
  onChoose,
  danger = false,
}: {
  label: string;
  onChoose: (() => void) | null;
  danger?: boolean;
}) {
  return (
    <button
      type="button"
      role="menuitem"
      className={danger ? "menu-item menu-item-danger" : "menu-item"}
      disabled={onChoose === null}
      onClick={() => onChoose?.()}
    >
      {label}
    </button>
  );
}

export function GroupMenu({ groupName, actions }: { groupName: string; actions: GroupMenuActions }) {
  const [state, setState] = useState<MenuState>("closed");
  const container = useClosingOutside(state, setState);
  const thenClose = (action: (() => void) | null) =>
    action === null
      ? null
      : () => {
          setState("closed");
          action();
        };

  return (
    <div className="menu-anchor" ref={container}>
      <button
        type="button"
        className="icon-button row-dots"
        aria-label={`More actions for ${groupName}`}
        aria-haspopup="menu"
        aria-expanded={state === "open"}
        title="Edit, move, delete"
        onClick={() => setState(state === "closed" ? "open" : "closed")}
      >
        <DotsIcon />
      </button>
      {state === "open" && (
        <div className="menu" role="menu" aria-label={`Actions for ${groupName}`}>
          <MenuItem label="Edit" onChoose={thenClose(actions.onEdit)} />
          <MenuItem label="Move up" onChoose={thenClose(actions.onMoveUp)} />
          <MenuItem label="Move down" onChoose={thenClose(actions.onMoveDown)} />
          <hr className="menu-separator" />
          <MenuItem label="Delete…" onChoose={() => setState("confirming")} danger />
        </div>
      )}
      {state === "confirming" && (
        <div className="menu">
          <ConfirmDelete
            groupName={groupName}
            onCancel={() => setState("closed")}
            onDelete={() => {
              setState("closed");
              actions.onDelete();
            }}
          />
        </div>
      )}
    </div>
  );
}
