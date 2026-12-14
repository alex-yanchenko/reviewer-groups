const CHROME_POPUP_MAX_HEIGHT_PX = 600;

const POPUP_MAX_HEIGHT_PROPERTY = "--popup-max-height";

const NO_ZOOM = 1;

export const popupCapAtZoom = (zoomFactor: number): number =>
  Number.isFinite(zoomFactor) && zoomFactor > 0
    ? Math.floor(CHROME_POPUP_MAX_HEIGHT_PX / zoomFactor)
    : CHROME_POPUP_MAX_HEIGHT_PX;

export const capPopupAtZoom = (root: HTMLElement, zoomFactor: number): void => {
  root.style.setProperty(POPUP_MAX_HEIGHT_PROPERTY, `${popupCapAtZoom(zoomFactor)}px`);
};

export const readPopupZoom = async (): Promise<number> => {
  try {
    const { defaultZoomFactor } = await chrome.tabs.getZoomSettings();
    return defaultZoomFactor ?? NO_ZOOM;
  } catch {
    return NO_ZOOM;
  }
};

export const popupMaxHeight = (popup: Element): number => {
  const cap = Number.parseFloat(getComputedStyle(popup).maxHeight);
  return Number.isFinite(cap) ? cap : CHROME_POPUP_MAX_HEIGHT_PX;
};
