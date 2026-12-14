import { mkdir } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { bundlePages, pageUrl, runHeadlessChrome } from "./chrome.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const output = resolve(here, "../docs/screenshots");

const shots = [
  { scene: "pick", width: 1280, height: 800 },
  { scene: "groups", width: 1280, height: 800 },
  { scene: "search", width: 1280, height: 800 },
  { scene: "save", width: 1280, height: 800 },
  { scene: "promo", width: 440, height: 280 },
  { scene: "marquee", width: 1400, height: 560 },
  { scene: "social", width: 1280, height: 640 },
];

await bundlePages(["scenes"]);
await mkdir(output, { recursive: true });

for (const { scene, width, height } of shots) {
  const file = resolve(output, `${scene}.png`);
  runHeadlessChrome({
    width,
    height,
    flags: ["--hide-scrollbars", "--blink-settings=preferredColorScheme=1", `--screenshot=${file}`],
    url: pageUrl("index.html", `#${scene}`),
  });
  console.log(`wrote ${file}`);
}
