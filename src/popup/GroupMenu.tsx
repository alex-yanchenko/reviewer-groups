import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type RefObject } from "react";
import { createPortal } from "react-dom";
import { ConfirmDelete } from "./ConfirmDelete";
import { DotsIcon } from "./icons";
import { popupMaxHeight } from "./popupHeight";

export interface GroupMenuActions {
  onEdit: () => void;
  onMoveUp: (() => void) | null;
  onMoveDown: (() => void) | null;
  onDelete: () => void;
}

type MenuState = "closed" | "open" | "confirming";

const GAP_PX = 4;

const FIXED_AND_HIDDEN_UNTIL_PLACED: CSSProperties = { position: "fixed", visibility: "hidden" };

interface Placement {
  top: number;
  popupMinHeight: number | null;
}

const topAbove = (rect: DOMRect, menuHeight: number) => Math.max(0, rect.top - GAP_PX - menuHeight);

const placementBeside = (
  rect: DOMRect,
  menuHeight: number,
  viewportHeight: number,
  popupCap: number,
): Placement => {
  const bottomIfBelow = rect.bottom + GAP_PX + menuHeight;
  if (bottomIfBelow <= viewportHeight) return { top: rect.bottom + GAP_PX, popupMinHeight: null };
  if (bottomIfBelow <= popupCap) return { top: rect.bottom + GAP_PX, popupMinHeight: bottomIfBelow };
  return { top: topAbove(rect, menuHeight), popupMinHeight: null };
};

const ROUNDING_PX = 1;

const growPopupFor = (popup: HTMLElement, menu: HTMLElement, rect: DOMRect, menuBottom: number) => {
  const minHeight = Math.ceil(menuBottom);
  popup.style.minHeight = `${minHeight}px`;
  const openAboveIfTheWindowStoppedShort = () => {
    if (window.innerHeight + ROUNDING_PX >= minHeight) return;
    popup.style.minHeight = "";
    menu.style.top = `${topAbove(rect, menu.offsetHeight)}px`;
    window.removeEventListener("resize", openAboveIfTheWindowStoppedShort);
  };
  window.addEventListener("resize", openAboveIfTheWindowStoppedShort);
  return () => {
    window.removeEventListener("resize", openAboveIfTheWindowStoppedShort);
    popup.style.minHeight = "";
  };
};

const placeBeside = (button: HTMLElement, menu: HTMLElement): (() => void) => {
  const rect = button.getBoundingClientRect();
  const popup = button.closest<HTMLElement>(".popup");
  const popupCap = popup === null ? window.innerHeight : popupMaxHeight(popup);
  const placement = placementBeside(rect, menu.offsetHeight, window.innerHeight, popupCap);
  menu.style.top = `${placement.top}px`;
  menu.style.right = `${Math.max(0, window.innerWidth - rect.right)}px`;
  menu.style.visibility = "visible";
  if (popup === null || placement.popupMinHeight === null) return () => undefined;
  return growPopupFor(popup, menu, rect, placement.popupMinHeight);
};

const enabledControls = (menu: HTMLElement | null): HTMLElement[] =>
  menu === null ? [] : Array.from(menu.querySelectorAll<HTMLElement>("button:not(:disabled)"));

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

const cycleFocus = (items: HTMLElement[], backwards: boolean) => {
  const index = items.findIndex((item) => item === document.activeElement);
  const target =
    index === -1
      ? backwards
        ? items.length - 1
        : 0
      : (index + (backwards ? -1 : 1) + items.length) % items.length;
  items[target]?.focus();
};

interface MenuParts {
  state: MenuState;
  setState: (state: MenuState) => void;
  anchor: RefObject<HTMLDivElement | null>;
  menu: RefObject<HTMLDivElement | null>;
  button: RefObject<HTMLButtonElement | null>;
}

const useMenuKeysAndClicks = ({ state, setState, anchor, menu, button }: MenuParts) => {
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
        if (state === "confirming") cycleFocus(enabledControls(menu.current), event.shiftKey);
        else closeAndReturn();
      } else if (state === "open") {
        const target = nextItem(enabledControls(menu.current), event.key);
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

const useCloseWhenPopupMovesUnderIt = ({ state, setState, anchor, menu, button }: MenuParts) => {
  useEffect(() => {
    if (state === "closed") return undefined;
    const placedWidth = window.innerWidth;
    const placedHeight = window.innerHeight;
    const closeKeepingFocus = () => {
      const focusWasInMenu = menu.current?.contains(document.activeElement) === true;
      setState("closed");
      if (focusWasInMenu) button.current?.focus({ preventScroll: true });
    };
    const onScroll = (event: Event) => {
      const scrolled = event.target;
      if (scrolled instanceof Node && anchor.current !== null && scrolled.contains(anchor.current)) {
        closeKeepingFocus();
      }
    };
    const onResize = () => {
      if (window.innerWidth !== placedWidth || window.innerHeight < placedHeight) closeKeepingFocus();
    };
    window.addEventListener("scroll", onScroll, true);
    window.addEventListener("resize", onResize);
    return () => {
      window.removeEventListener("scroll", onScroll, true);
      window.removeEventListener("resize", onResize);
    };
  }, [state, setState, anchor, menu, button]);
};

const usePlacementBesideButtonWithFocus = (
  state: MenuState,
  button: RefObject<HTMLButtonElement | null>,
  menu: RefObject<HTMLDivElement | null>,
) => {
  useLayoutEffect(() => {
    const anchoredTo = button.current;
    const element = menu.current;
    if (state === "closed" || anchoredTo === null || element === null) return undefined;
    const releasePopupHeight = placeBeside(anchoredTo, element);
    enabledControls(element)[0]?.focus();
    return releasePopupHeight;
  }, [state, button, menu]);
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
  useCloseWhenPopupMovesUnderIt({ state, setState, anchor, menu, button });
  usePlacementBesideButtonWithFocus(state, button, menu);
  const thenClose = (action: (() => void) | null) =>
    action === null
      ? null
      : () => {
          setState("closed");
          action();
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
            style={FIXED_AND_HIDDEN_UNTIL_PLACED}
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
          <div className="menu" ref={menu} style={FIXED_AND_HIDDEN_UNTIL_PLACED}>
            <ConfirmDelete
              groupName={groupName}
              focusCancelOnMount={false}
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
