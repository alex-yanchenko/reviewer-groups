import { execFileSync, spawn } from "node:child_process";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import { fileURLToPath, pathToFileURL } from "node:url";
import { build } from "esbuild";

const here = dirname(fileURLToPath(import.meta.url));

const defaultChrome =
  process.platform === "darwin"
    ? "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
    : "google-chrome";

const chrome = process.env.CHROME_PATH ?? defaultChrome;

const HEADLESS_FLAGS = [
  "--headless=new",
  "--disable-gpu",
  "--force-device-scale-factor=1",
  "--allow-file-access-from-files",
  "--no-first-run",
  "--no-default-browser-check",
  "--disable-dev-shm-usage",
  ...(process.env.CHROME_FLAGS ?? "").split(" ").filter(Boolean),
];

export const bundlePages = (entries) =>
  build({
    entryPoints: Object.fromEntries(entries.map((entry) => [entry, resolve(here, `${entry}.tsx`)])),
    outdir: resolve(here, ".build"),
    bundle: true,
    format: "iife",
    platform: "browser",
    jsx: "automatic",
    define: { "process.env.NODE_ENV": '"production"' },
    logLevel: "warning",
  });

export const pageUrl = (page, search) => `${pathToFileURL(resolve(here, page)).href}${search}`;

export const runHeadlessChrome = ({ width, height, flags, url }) =>
  execFileSync(
    chrome,
    [...HEADLESS_FLAGS, `--window-size=${width},${height}`, "--virtual-time-budget=6000", ...flags, url],
    { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] },
  );

class ChromeDidNotStartError extends Error {
  name = "ChromeDidNotStartError";
  constructor(chromeSaid) {
    super(
      `${chrome} did not open a DevTools port. Set CHROME_PATH to a Chrome or Chromium binary, and CHROME_FLAGS to any flags it needs. Chrome said:\n${chromeSaid}`,
    );
  }
}

class DevToolsCallError extends Error {
  name = "DevToolsCallError";
  constructor(method, message) {
    super(`${method}: ${message}`);
  }
}

const CHROME_START_TIMEOUT_MS = 60_000;

const PORT_FILE_POLL_MS = 100;

const devToolsPort = async (profile, chromeSaid) => {
  for (let waited = 0; waited < CHROME_START_TIMEOUT_MS; waited += PORT_FILE_POLL_MS) {
    const written = await readFile(join(profile, "DevToolsActivePort"), "utf8").catch(() => "");
    const [port] = written.split("\n");
    if (port) return port;
    await sleep(PORT_FILE_POLL_MS);
  }
  throw new ChromeDidNotStartError(chromeSaid());
};

const lastWordsOf = (browser) => {
  let said = "";
  browser.stderr.setEncoding("utf8");
  browser.stderr.on("data", (chunk) => {
    said = `${said}${chunk}`.slice(-4000);
  });
  browser.on("error", (error) => {
    said = `${said}${error.message}`;
  });
  return () => said;
};

const connect = async (webSocketUrl) => {
  const socket = new WebSocket(webSocketUrl);
  await new Promise((opened, failed) => {
    socket.addEventListener("open", opened, { once: true });
    socket.addEventListener("error", failed, { once: true });
  });
  const waiting = new Map();
  let lastId = 0;
  socket.addEventListener("message", ({ data }) => {
    const reply = JSON.parse(data);
    const call = waiting.get(reply.id);
    if (call === undefined) return;
    waiting.delete(reply.id);
    if (reply.error) call.failed(new DevToolsCallError(call.method, reply.error.message));
    else call.done(reply.result);
  });
  const send = (method, params = {}) =>
    new Promise((done, failed) => {
      lastId += 1;
      waiting.set(lastId, { method, done, failed });
      socket.send(JSON.stringify({ id: lastId, method, params }));
    });
  const evaluate = async (expression) => {
    const { result } = await send("Runtime.evaluate", { expression, returnByValue: true });
    return result.value;
  };
  return { send, evaluate, close: () => socket.close() };
};

export const launchChrome = async () => {
  const profile = await mkdtemp(join(tmpdir(), "reviewer-groups-chrome-"));
  const browser = spawn(
    chrome,
    [...HEADLESS_FLAGS, "--remote-debugging-port=0", `--user-data-dir=${profile}`, "about:blank"],
    { stdio: ["ignore", "ignore", "pipe"] },
  );
  const chromeSaid = lastWordsOf(browser);
  const port = await devToolsPort(profile, chromeSaid).catch((error) => {
    browser.kill();
    throw error;
  });
  const endpoint = `http://127.0.0.1:${port}`;
  return {
    openPage: async () => {
      const target = await (await fetch(`${endpoint}/json/new?about:blank`, { method: "PUT" })).json();
      const page = await connect(target.webSocketDebuggerUrl);
      return {
        ...page,
        close: async () => {
          page.close();
          await fetch(`${endpoint}/json/close/${target.id}`);
        },
      };
    },
    close: async () => {
      browser.kill();
      await rm(profile, { recursive: true, force: true, maxRetries: 5 });
    },
  };
};
