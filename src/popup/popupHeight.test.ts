import { afterEach, describe, expect, it, vi } from "vitest";
import { capPopupAtZoom, popupCapAtZoom, popupMaxHeight, readPopupZoom } from "./popupHeight";

const root = document.documentElement;

afterEach(() => {
  vi.unstubAllGlobals();
  root.style.removeProperty("--popup-max-height");
});

describe("popupCapAtZoom", () => {
  it("divides Chrome's 600px popup limit by the zoom, so 125% leaves 480px and 150% leaves 400px", () => {
    expect([1, 1.25, 1.5, 0.9].map(popupCapAtZoom)).toEqual([600, 480, 400, 666]);
  });

  it("keeps Chrome's 600px when the zoom is not a usable number", () => {
    expect([0, -1, Number.NaN, Number.POSITIVE_INFINITY].map(popupCapAtZoom)).toEqual([600, 600, 600, 600]);
  });
});

describe("capPopupAtZoom", () => {
  it("sets the popup's height cap for the zoom, and a window that has not grown yet never changes it", () => {
    capPopupAtZoom(root, 1.25);
    vi.stubGlobal("innerHeight", 120);
    window.dispatchEvent(new Event("resize"));

    expect(root.style.getPropertyValue("--popup-max-height")).toBe("480px");
  });
});

describe("readPopupZoom", () => {
  it("reads Chrome's default zoom, which is the zoom the popup opens at", async () => {
    vi.stubGlobal("chrome", {
      tabs: { getZoomSettings: () => Promise.resolve({ defaultZoomFactor: 1.25 }) },
    });

    expect(await readPopupZoom()).toBe(1.25);
  });

  it("assumes 100% when Chrome gives no default zoom", async () => {
    vi.stubGlobal("chrome", { tabs: { getZoomSettings: () => Promise.resolve({}) } });

    expect(await readPopupZoom()).toBe(1);
  });

  it("assumes 100% when Chrome cannot read the zoom settings", async () => {
    vi.stubGlobal("chrome", { tabs: { getZoomSettings: () => Promise.reject(new Error("No tab")) } });

    expect(await readPopupZoom()).toBe(1);
  });
});

describe("popupMaxHeight", () => {
  it("reads the popup's height cap from its style, and falls back to Chrome's 600px", () => {
    const popup = document.body.appendChild(document.createElement("main"));
    const unstyled = popupMaxHeight(popup);
    popup.style.maxHeight = "480px";
    const styled = popupMaxHeight(popup);
    popup.remove();

    expect([unstyled, styled]).toEqual([600, 480]);
  });
});
