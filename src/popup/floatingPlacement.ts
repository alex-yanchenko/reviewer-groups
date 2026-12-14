import { popupMaxHeight } from "./popupHeight";

const ROUNDING_PX = 1;

interface Placement {
  top: number;
  popupMinHeight: number | null;
}

const topAbove = (rect: DOMRect, gap: number, height: number) => Math.max(0, rect.top - gap - height);

const placementBelow = (
  rect: DOMRect,
  {
    height,
    gap,
    viewportHeight,
    popupCap,
  }: { height: number; gap: number; viewportHeight: number; popupCap: number },
): Placement => {
  const bottomIfBelow = rect.bottom + gap + height;
  if (bottomIfBelow <= viewportHeight) return { top: rect.bottom + gap, popupMinHeight: null };
  if (bottomIfBelow <= popupCap) return { top: rect.bottom + gap, popupMinHeight: bottomIfBelow };
  return { top: topAbove(rect, gap, height), popupMinHeight: null };
};

const growPopupFor = (
  popup: HTMLElement,
  floating: HTMLElement,
  { rect, gap, bottom }: { rect: DOMRect; gap: number; bottom: number },
) => {
  const minHeight = Math.ceil(bottom);
  popup.style.minHeight = `${minHeight}px`;
  const openAboveIfTheWindowStoppedShort = () => {
    if (window.innerHeight + ROUNDING_PX >= minHeight) return;
    popup.style.minHeight = "";
    floating.style.top = `${topAbove(rect, gap, floating.offsetHeight)}px`;
    window.removeEventListener("resize", openAboveIfTheWindowStoppedShort);
  };
  window.addEventListener("resize", openAboveIfTheWindowStoppedShort);
  return () => {
    window.removeEventListener("resize", openAboveIfTheWindowStoppedShort);
    popup.style.minHeight = "";
  };
};

export const placeBelowGrowingThePopup = (
  anchor: HTMLElement,
  floating: HTMLElement,
  gap: number,
): (() => void) => {
  const rect = anchor.getBoundingClientRect();
  const popup = anchor.closest<HTMLElement>(".popup");
  const popupCap = popup === null ? window.innerHeight : popupMaxHeight(popup);
  const placement = placementBelow(rect, {
    height: floating.offsetHeight,
    gap,
    viewportHeight: window.innerHeight,
    popupCap,
  });
  floating.style.top = `${placement.top}px`;
  floating.style.visibility = "visible";
  if (popup === null || placement.popupMinHeight === null) return () => undefined;
  return growPopupFor(popup, floating, { rect, gap, bottom: placement.popupMinHeight });
};

export const placeBelowInsideItsScrollArea = (
  anchor: HTMLElement,
  floating: HTMLElement,
  gap: number,
): (() => void) => {
  const rect = anchor.getBoundingClientRect();
  const popup = anchor.closest<HTMLElement>(".popup");
  const area = anchor.closest<HTMLElement>(".scroll");
  const height = floating.offsetHeight;
  const bottomIfBelow = rect.bottom + gap + height;
  const areaBottom = area === null ? window.innerHeight : area.getBoundingClientRect().bottom;
  floating.style.visibility = "visible";
  floating.style.top = `${rect.bottom + gap}px`;
  if (bottomIfBelow <= areaBottom || popup === null) return () => undefined;
  const grownHeight = popup.getBoundingClientRect().height + (bottomIfBelow - areaBottom);
  if (grownHeight <= popupMaxHeight(popup))
    return growPopupFor(popup, floating, { rect, gap, bottom: grownHeight });
  floating.style.top = `${topAbove(rect, gap, height)}px`;
  return () => undefined;
};

export const closesWhenThePopupMoves = (anchor: HTMLElement, close: () => void): (() => void) => {
  const placedAt = anchor.getBoundingClientRect().top;
  const placedWidth = window.innerWidth;
  const placedHeight = window.innerHeight;
  const onScroll = (event: Event) => {
    const scrolled = event.target;
    const moved = anchor.getBoundingClientRect().top !== placedAt;
    if (moved && scrolled instanceof Node && scrolled.contains(anchor)) close();
  };
  const onResize = () => {
    if (window.innerWidth !== placedWidth || window.innerHeight < placedHeight) close();
  };
  window.addEventListener("scroll", onScroll, true);
  window.addEventListener("resize", onResize);
  return () => {
    window.removeEventListener("scroll", onScroll, true);
    window.removeEventListener("resize", onResize);
  };
};
