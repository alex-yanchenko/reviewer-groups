const CHROME_POPUP_MAX_HEIGHT_PX = 600;

const POPUP_MAX_HEIGHT_PROPERTY = "--popup-max-height";

const WINDOW_SETTLE_MS = 100;

const SMALLEST_POPUP_CAP_PX = 200;

export const popupMaxHeight = (popup: Element): number => {
  const cap = Number.parseFloat(getComputedStyle(popup).maxHeight);
  return Number.isFinite(cap) ? cap : CHROME_POPUP_MAX_HEIGHT_PX;
};

export const keepPopupWithinWindow = (view: Window): (() => void) => {
  const root = view.document.documentElement;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const pageOverflows = () => root.scrollHeight > view.innerHeight;
  const capAtWindowIfStillShort = (height: number) => {
    if (pageOverflows() && view.innerHeight === height) {
      root.style.setProperty(POPUP_MAX_HEIGHT_PROPERTY, `${height}px`);
    }
  };
  const check = () => {
    if (!pageOverflows() || view.innerHeight < SMALLEST_POPUP_CAP_PX) return;
    const height = view.innerHeight;
    clearTimeout(timer);
    timer = setTimeout(() => capAtWindowIfStillShort(height), WINDOW_SETTLE_MS);
  };
  const observer = new ResizeObserver(check);
  observer.observe(root);
  view.addEventListener("resize", check);
  return () => {
    observer.disconnect();
    view.removeEventListener("resize", check);
    clearTimeout(timer);
  };
};
