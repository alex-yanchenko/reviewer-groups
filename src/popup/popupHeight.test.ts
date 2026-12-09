import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { keepPopupWithinWindow, popupMaxHeight } from "./popupHeight";

const root = document.documentElement;

let observed: (() => void) | null = null;

const letTheWindowSettle = () => vi.runAllTimers();

const pageHeight = (height: number) => vi.spyOn(root, "scrollHeight", "get").mockReturnValue(height);

const windowHeight = (height: number) => vi.stubGlobal("innerHeight", height);

beforeEach(() => {
  vi.useFakeTimers();
  observed = null;
  vi.stubGlobal(
    "ResizeObserver",
    class {
      constructor(callback: () => void) {
        observed = callback;
      }
      observe() {}
      disconnect() {}
    },
  );
});

afterEach(() => {
  vi.useRealTimers();
  root.style.removeProperty("--popup-max-height");
});

describe("keepPopupWithinWindow", () => {
  it("caps the popup at the window's height when Chrome stops the window short of the page, as at 125% zoom", () => {
    windowHeight(480);
    pageHeight(600);
    const stop = keepPopupWithinWindow(window);

    observed?.();
    letTheWindowSettle();
    stop();

    expect(root.style.getPropertyValue("--popup-max-height")).toBe("480px");
  });

  it("leaves the popup alone while the page fits the window", () => {
    windowHeight(600);
    pageHeight(600);
    const stop = keepPopupWithinWindow(window);

    observed?.();
    letTheWindowSettle();
    stop();

    expect(root.style.getPropertyValue("--popup-max-height")).toBe("");
  });

  it("waits out a window that is still growing to the page, so the popup is not stuck at a passing height", () => {
    windowHeight(120);
    pageHeight(600);
    const stop = keepPopupWithinWindow(window);

    observed?.();
    windowHeight(600);
    letTheWindowSettle();
    stop();

    expect(root.style.getPropertyValue("--popup-max-height")).toBe("");
  });

  it("never caps the popup at the tiny window Chrome opens it in before sizing it to the page", () => {
    windowHeight(25);
    pageHeight(600);
    const stop = keepPopupWithinWindow(window);

    observed?.();
    letTheWindowSettle();
    stop();

    expect(root.style.getPropertyValue("--popup-max-height")).toBe("");
  });

  it("checks again when the window resizes", () => {
    windowHeight(600);
    pageHeight(600);
    const stop = keepPopupWithinWindow(window);

    windowHeight(400);
    window.dispatchEvent(new Event("resize"));
    letTheWindowSettle();
    stop();

    expect(root.style.getPropertyValue("--popup-max-height")).toBe("400px");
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
