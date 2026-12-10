import { mkdir, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { parseArgs } from "node:util";
import { setTimeout as sleep } from "node:timers/promises";
import { bundlePages, launchChrome, pageUrl } from "./chrome.mjs";

const POPUP_WIDTH = 360;
const CHROME_MIN_POPUP_HEIGHT = 25;
const POPUP_CAPS = [
  { cap: 600, label: "Chrome's tallest popup, 600px" },
  { cap: 480, label: "the same popup at 125% page zoom, 480px" },
  { cap: 400, label: "the same popup at 150% page zoom, 400px" },
];
const AUTOSIZE_EVERY_MS = 25;
const REPORT_TIMEOUT_MS = 20_000;

const READ_REPORT = 'document.getElementById("layout-report")?.textContent ?? null';
const READ_CONTENT_HEIGHT = "Math.ceil(document.body?.scrollHeight ?? 0)";

class LayoutReportMissingError extends Error {
  name = "LayoutReportMissingError";
  constructor(view) {
    super(`The ${view} view published no layout report within ${REPORT_TIMEOUT_MS}ms.`);
  }
}

const { values: options } = parseArgs({ options: { screenshots: { type: "string" } } });
const screenshotDirectory = options.screenshots === undefined ? null : resolve(options.screenshots);

const sizeViewport = (page, height) =>
  page.send("Emulation.setDeviceMetricsOverride", {
    width: POPUP_WIDTH,
    height,
    deviceScaleFactor: screenshotDirectory === null ? 1 : 2,
    mobile: false,
  });

const renderLikeChromePopup = async (page, view, cap) => {
  let height = CHROME_MIN_POPUP_HEIGHT;
  await sizeViewport(page, height);
  await page.send("Page.navigate", { url: pageUrl("layout.html", `?view=${view}&cap=${cap}`) });
  const deadline = Date.now() + REPORT_TIMEOUT_MS;
  while (Date.now() < deadline) {
    const report = await page.evaluate(READ_REPORT);
    if (report !== null) return JSON.parse(report);
    const content = (await page.evaluate(READ_CONTENT_HEIGHT)) ?? 0;
    const sizedToContent = Math.min(Math.max(content, CHROME_MIN_POPUP_HEIGHT), cap);
    if (sizedToContent !== height) {
      height = sizedToContent;
      await sizeViewport(page, height);
    }
    await sleep(AUTOSIZE_EVERY_MS);
  }
  throw new LayoutReportMissingError(view);
};

const saveScreenshot = async (page, name) => {
  if (screenshotDirectory === null) return;
  const { data } = await page.send("Page.captureScreenshot", { format: "png" });
  await writeFile(join(screenshotDirectory, `${name}.png`), Buffer.from(data, "base64"));
};

await bundlePages(["layout"]);
if (screenshotDirectory !== null) await mkdir(screenshotDirectory, { recursive: true });
const chrome = await launchChrome();
let failed = 0;
let checked = 0;
try {
  const page = await chrome.openPage();
  const { views } = await renderLikeChromePopup(page, "", POPUP_CAPS[0].cap);
  for (const { cap, label } of POPUP_CAPS) {
    console.log(`\n${label}`);
    for (const view of views) {
      const report = await renderLikeChromePopup(page, view, cap);
      await saveScreenshot(page, `${view}-${cap}`);
      checked += 1;
      const sizes = `window ${report.windowHeight}px, page ${report.documentHeight}px, popup ${report.popupHeight}px, content ${report.naturalHeight}px`;
      if (report.problems.length === 0) {
        console.log(`ok   ${view}: ${sizes}`);
        continue;
      }
      failed += 1;
      console.log(`FAIL ${view}: ${sizes}`);
      for (const problem of report.problems) console.log(`     - ${problem}`);
    }
  }
  await page.close();
} finally {
  await chrome.close();
}
if (failed > 0) {
  console.log(`\n${failed} of ${checked} popup renders break the layout rule.`);
  process.exitCode = 1;
} else {
  console.log(`\nAll ${checked} popup renders keep one scroll area and never scroll the page.`);
}
