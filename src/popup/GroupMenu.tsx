import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type RefObject } from "react";
import { createPortal } from "react-dom";
import { ConfirmDelete } from "./ConfirmDelete";
import { DotsIcon } from "./icons";

export interface GroupMenuActions {
  onEdit: () => void;
  onMoveUp: (() => void) | null;
  onMoveDown: (() => void) | null;
  onDelete: () => void;
}

type MenuState = "closed" | "open" | "confirming";

const GAP_PX = 4;

const HIDDEN_UNTIL_PLACED: CSSProperties = { visibility: "hidden" };

const placeBeside = (button: HTMLElement, menu: HTMLElement): void => {
  const rect = button.getBoundingClientRect();
  const height = menu.offsetHeight;
  const fitsBelow = rect.bottom + GAP_PX + height <= window.innerHeight;
  const top = fitsBelow ? rect.bottom + GAP_PX : Math.max(0, rect.top - GAP_PX - height);
  menu.style.top = `${top}px`;
  menu.style.right = `${Math.max(0, window.innerWidth - rect.right)}px`;
  menu.style.visibility = "visible";
};

const enabledItems = (menu: HTMLElement | null): HTMLElement[] =>
  menu === null ? [] : Array.from(menu.querySelectorAll<HTMLElement>('[role="menuitem"]:not(:disabled)'));

const nextItem = (items: HTMLElement[], key: string): HTMLElement | undefined => {
  const index = items.findIndex((item) => item === document.activeElement);
  const last = items.length - 1;
  const target = {
    ArrowDown: index >= last ? 0 : index + 1,
    ArrowUp: index <= 0 ? last : index - 1,
    Home: 0,
    End: last,
  }[key];
  return target === undefined ? undefined : items[target];
};

const useMenuKeysAndClicks = ({
  state,
  setState,
  anchor,
  menu,
  button,
}: {
  state: MenuState;
  setState: (state: MenuState) => void;
  anchor: RefObject<HTMLDivElement | null>;
  menu: RefObject<HTMLDivElement | null>;
  button: RefObject<HTMLButtonElement | null>;
}) => {
  useEffect(() => {
    if (state === "closed") return undefined;
    const closeAndReturn = () => {
      setState("closed");
      button.current?.focus();
    };
    const closeOutside = (event: MouseEvent) => {
      const inside =
        event.target instanceof Node &&
        (anchor.current?.contains(event.target) === true || menu.current?.contains(event.target) === true);
      if (!inside) setState("closed");
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") closeAndReturn();
      else if (event.key === "Tab") {
        event.preventDefault();
        closeAndReturn();
      } else if (state === "open") {
        const target = nextItem(enabledItems(menu.current), event.key);
        if (target === undefined) return;
        event.preventDefault();
        target.focus();
      }
    };
    document.addEventListener("mousedown", closeOutside);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", closeOutside);
      document.removeEventListener("keydown", onKey);
    };
  }, [state, setState, anchor, menu, button]);
};

const usePlacementBesideButton = (
  state: MenuState,
  button: RefObject<HTMLButtonElement | null>,
  menu: RefObject<HTMLDivElement | null>,
) => {
  useLayoutEffect(() => {
    const anchoredTo = button.current;
    const element = menu.current;
    if (state === "closed" || anchoredTo === null || element === null) return;
    placeBeside(anchoredTo, element);
  }, [state, button, menu]);
};

const useFocusFirstItemOnOpen = (state: MenuState, menu: RefObject<HTMLDivElement | null>) => {
  useEffect(() => {
    if (state === "open") enabledItems(menu.current)[0]?.focus();
  }, [state, menu]);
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
  const anchor = useRef<HTMLDivElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  useMenuKeysAndClicks({ state, setState, anchor, menu, button });
  useFocusFirstItemOnOpen(state, menu);
  usePlacementBesideButton(state, button, menu);
  const thenClose = (action: (() => void) | null) =>
    action === null
      ? null
      : () => {
          setState("closed");
          action();
          button.current?.focus();
        };

  return (
    <div className="menu-anchor" ref={anchor}>
      <button
        type="button"
        ref={button}
        className="icon-button row-dots"
        aria-label={`More actions for ${groupName}`}
        aria-haspopup="menu"
        aria-expanded={state === "open"}
        title="Edit, move, delete"
        onClick={() => setState(state === "closed" ? "open" : "closed")}
      >
        <DotsIcon />
      </button>
      {state === "open" &&
        createPortal(
          <div
            className="menu"
            role="menu"
            aria-label={`Actions for ${groupName}`}
            ref={menu}
            style={HIDDEN_UNTIL_PLACED}
          >
            <MenuItem label="Edit" onChoose={thenClose(actions.onEdit)} />
            <MenuItem label="Move up" onChoose={thenClose(actions.onMoveUp)} />
            <MenuItem label="Move down" onChoose={thenClose(actions.onMoveDown)} />
            <hr className="menu-separator" />
            <MenuItem label="Delete…" onChoose={() => setState("confirming")} danger />
          </div>,
          document.body,
        )}
      {state === "confirming" &&
        createPortal(
          <div className="menu" ref={menu} style={HIDDEN_UNTIL_PLACED}>
            <ConfirmDelete
              groupName={groupName}
              onCancel={() => {
                setState("closed");
                button.current?.focus();
              }}
              onDelete={() => {
                setState("closed");
                actions.onDelete();
              }}
            />
          </div>,
          document.body,
        )}
    </div>
  );
}
