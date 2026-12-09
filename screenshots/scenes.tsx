import { QueryClientProvider } from "@tanstack/react-query";
import pWaitFor from "p-wait-for";
import { createRoot } from "react-dom/client";
import type { Group } from "../src/groups/group";
import type { StorageArea } from "../src/groups/storage";
import type {
  ListReviewersReply,
  LookUpGroupReply,
  RequestReviewReply,
  ReviewerCandidate,
  ReviewState,
} from "../src/messages";
import { App } from "../src/popup/App";
import { EMPTY_DIRECTORY } from "../src/popup/directory";
import { EMPTY_DRAFT, type Draft } from "../src/popup/draft";
import { editOf } from "../src/popup/groupSettings";
import type { PopupTab } from "../src/popup/lastTab";
import { OpenRequestCounter } from "../src/popup/openRequestCounter";
import { NO_TICKS, pullRequestMemory, type Ticks } from "../src/popup/pullRequestMemory";
import { createPopupQueryClient } from "../src/popup/queryClient";
import "../src/popup/popup.css";
import "./scenes.css";

const PULL_REQUEST = "northwind/storefront#482";

interface Person {
  login: string;
  name: string;
  color: string;
  requested?: boolean;
  review?: ReviewState;
}

const avatarFor = ({ login, name, color }: Person): string => {
  const team = login.includes("/");
  const initials = name
    .split(" ")
    .map((word) => word[0] ?? "")
    .join("")
    .slice(0, 2)
    .toUpperCase();
  const shape = team
    ? `<rect width="40" height="40" rx="8" fill="${color}"/>`
    : `<circle cx="20" cy="20" r="20" fill="${color}"/>`;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 40 40">${shape}<text x="20" y="25" text-anchor="middle" font-family="Helvetica,Arial,sans-serif" font-size="15" font-weight="600" fill="#fff">${initials}</text></svg>`;
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
};

const onThePullRequest: Person[] = [
  { login: "leo-martins", name: "Leo Martins", color: "#9a6700", requested: true },
  { login: "sam-okafor", name: "Sam Okafor", color: "#1a7f37", review: "approved" },
  { login: "river-chen", name: "River Chen", color: "#2f81f7", review: "changesRequested" },
  { login: "priya-nair", name: "Priya Nair", color: "#bf3989", review: "commented" },
  { login: "maya-kowalski", name: "Maya Kowalski", color: "#8250df" },
  { login: "noor-haddad", name: "Noor Haddad", color: "#6e40c9" },
  { login: "tomas-marin", name: "Tomas Marin", color: "#0f766e" },
  { login: "ada-park", name: "Ada Park", color: "#cf222e" },
  { login: "northwind/frontend", name: "Frontend team", color: "#57606a" },
];

const toCandidate = (person: Person): ReviewerCandidate => ({
  login: person.login,
  description: person.name,
  avatarUrl: avatarFor(person),
  available: true,
  reviewState: person.review ?? null,
  team: person.login.includes("/"),
  requested: person.requested ?? false,
});

const listReviewers = (query: string): Promise<ListReviewersReply> => {
  const needle = query.toLowerCase();
  const found = onThePullRequest.filter(
    (person) => person.login.includes(needle) || person.name.toLowerCase().includes(needle),
  );
  return Promise.resolve({
    ok: true,
    candidates: found.map(toCandidate),
    reviewed: onThePullRequest.flatMap(({ login, review }) =>
      review === undefined ? [] : [{ login, reviewState: review, requested: false }],
    ),
  });
};

const lookUpGroup = (members: string[]): Promise<LookUpGroupReply> =>
  Promise.resolve({
    ok: true,
    author: null,
    members: members.map((member) => {
      const person = onThePullRequest.find(({ login }) => login === member);
      return { member, candidate: person === undefined ? null : toCandidate(person) };
    }),
  });

const group = (id: string, name: string, members: string[], options: Partial<Group> = {}): Group => ({
  id,
  name,
  members,
  ...options,
});

const groups: Group[] = [
  group(
    "platform",
    "Platform",
    [
      "river-chen",
      "priya-nair",
      "sam-okafor",
      "maya-kowalski",
      "noor-haddad",
      "leo-martins",
      "northwind/frontend",
    ],
    { ask: 3, repos: ["northwind/storefront"] },
  ),
  group("web", "Storefront web", ["leo-martins", "maya-kowalski", "tomas-marin"], {
    repos: ["northwind/storefront"],
  }),
  group("frontend", "Frontend", ["river-chen", "priya-nair"], { repos: ["northwind/*"] }),
  group("payments", "Payments", ["priya-nair", "sam-okafor", "maya-kowalski"]),
  group("oncall", "On call this week", ["sam-okafor", "maya-kowalski", "noor-haddad", "leo-martins"]),
  group("mobile", "Mobile", ["maya-kowalski", "noor-haddad", "tomas-marin", "ada-park"]),
  group("data", "Data platform", ["noor-haddad", "leo-martins"]),
  group("design", "Design review", ["river-chen", "priya-nair", "sam-okafor"]),
  group("security", "Security", ["ada-park", "tomas-marin"]),
  group("docs", "Docs", ["sam-okafor", "maya-kowalski", "noor-haddad"]),
  group("infra", "Infra", ["maya-kowalski", "noor-haddad"]),
  group("search", "Search", ["noor-haddad", "leo-martins", "tomas-marin"]),
];

const requestReview = (): Promise<RequestReviewReply> =>
  Promise.resolve({
    ok: true,
    outcome: {
      added: ["maya-kowalski"],
      alreadyRequested: [],
      unavailable: [],
      notFound: [],
      unconfirmed: [],
      dropped: [],
      gone: [],
      skippedReviewed: [
        { login: "priya-nair", reviewState: "commented" },
        { login: "sam-okafor", reviewState: "approved" },
      ],
    },
  });

class SceneElementMissingError extends Error {
  override readonly name = "SceneElementMissingError";
  constructor(elementName: string) {
    super(`The scene never showed "${elementName}".`);
  }
}

const findButton = (name: string) =>
  [...document.querySelectorAll("button")].find(
    (button) => button.textContent === name || button.getAttribute("aria-label") === name,
  );

const waitForButton = async (name: string): Promise<HTMLButtonElement> => {
  await pWaitFor(() => findButton(name) !== undefined, { interval: 20, timeout: 3000 });
  const button = findButton(name);
  if (button === undefined) throw new SceneElementMissingError(name);
  return button;
};

const waitForText = (text: string) =>
  pWaitFor(() => document.body.textContent?.includes(text) ?? false, { interval: 20, timeout: 3000 });

const typeInto = (input: HTMLInputElement, value: string) => {
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set?.call(input, value);
  input.dispatchEvent(new Event("input", { bubbles: true }));
};

const waitForInput = async (label: string): Promise<HTMLInputElement> => {
  const find = () => document.querySelector<HTMLInputElement>(`input[aria-label="${label}"]`);
  await pWaitFor(() => find() !== null, { interval: 20, timeout: 3000 });
  const input = find();
  if (input === null) throw new SceneElementMissingError(label);
  return input;
};

const settle = () => new Promise((resolve) => setTimeout(resolve, 400));

const openRequestsByLogin: Record<string, number> = {
  "river-chen": 2,
  "priya-nair": 5,
  "sam-okafor": 1,
  "maya-kowalski": 3,
  "noor-haddad": 0,
  "leo-martins": 4,
  "tomas-marin": 1,
};

const countOpenRequests = (login: string) =>
  Promise.resolve({ ok: true as const, count: openRequestsByLogin[login] ?? 0 });

interface Scene {
  title: string;
  caption: string;
  tab: PopupTab;
  ticks: Ticks;
  draft: Draft;
  play: () => Promise<void>;
}

const pickScene: Scene = {
  title: "Tick groups. Request them in one go.",
  caption: "Everyone new is named once. People who already reviewed are skipped unless you tick them.",
  tab: "groups",
  ticks: { ...NO_TICKS, groups: ["frontend", "payments"] },
  draft: EMPTY_DRAFT,
  play: async () => {
    await waitForButton("Request 1");
  },
};

const firstGroup = groups[0] ?? group("platform", "Platform", ["river-chen"]);

const scenes: Record<string, Scene> = {
  pick: pickScene,
  groups: {
    title: "One click per group.",
    caption: "Each row says what is new on the pull request. Its send button requests that group alone.",
    tab: "groups",
    ticks: NO_TICKS,
    draft: EMPTY_DRAFT,
    play: async () => {
      (await waitForButton("Request Payments")).click();
      await waitForText("Requested maya-kowalski from Payments");
    },
  },
  search: {
    title: "Search everyone who can review.",
    caption:
      "Not only the suggestions: search finds anyone GitHub would let you request, with their review load.",
    tab: "people",
    ticks: { ...NO_TICKS, people: ["maya-kowalski"] },
    draft: EMPTY_DRAFT,
    play: async () => {
      typeInto(await waitForInput("Search people"), "ma");
      await waitForText("Tomas Marin");
    },
  },
  save: {
    title: "No token. No setup.",
    caption: "It uses the GitHub session you are already signed in with, and only the tab you click it on.",
    tab: "groups",
    ticks: NO_TICKS,
    draft: { editing: editOf(firstGroup) },
    play: async () => {
      await waitForText("More options");
    },
  },
};

const renderPromo = (root: HTMLElement) => {
  document.body.classList.add("promo");
  createRoot(root).render(
    <div className="promo-tile">
      <img src="../public/icons/icon-128.png" alt="" width={96} height={96} />
      <div>
        <h1>Reviewer Groups</h1>
        <p>Request GitHub reviews from a whole group in one click.</p>
      </div>
    </div>,
  );
  document.body.dataset.ready = "true";
};

const socialScene: Scene = {
  ...pickScene,
  title: "Reviewer Groups",
  caption: "Request GitHub pull request reviews from saved groups. No token, no setup.",
};

const memoryArea = (initial: Record<string, unknown>): StorageArea => {
  const stored = { ...initial };
  return {
    get: (key) => Promise.resolve(key === null ? { ...stored } : { [key]: stored[key] }),
    set: (items) => {
      Object.assign(stored, items);
      return Promise.resolve();
    },
    remove: () => Promise.resolve(),
  };
};

const renderScene = async (root: HTMLElement, scene: Scene, layout: "store" | "social") => {
  document.body.classList.add(layout);
  const queryClient = createPopupQueryClient();
  createRoot(root).render(
    <div className="stage">
      <section className="pitch">
        <img src="../public/icons/icon-128.png" alt="" width={72} height={72} />
        <h1>{scene.title}</h1>
        <p>{scene.caption}</p>
        {layout === "social" && <p className="repo">github.com/alex-yanchenko/reviewer-groups</p>}
      </section>
      <section className="window">
        <QueryClientProvider client={queryClient}>
          <App
            store={{
              load: () => Promise.resolve({ groups, unreadable: 0, unreadableNames: [] }),
              save: () => Promise.resolve(),
              watch: () => () => undefined,
            }}
            drafts={{ load: () => Promise.resolve(scene.draft), save: () => Promise.resolve() }}
            directory={{ load: () => Promise.resolve(EMPTY_DIRECTORY), save: () => Promise.resolve() }}
            repoOrders={{
              load: () => Promise.resolve([]),
              save: () => Promise.resolve(),
              watch: () => () => undefined,
            }}
            memory={pullRequestMemory(memoryArea({ [`ticks:${PULL_REQUEST}`]: scene.ticks }))}
            lastTab={{ load: () => Promise.resolve(scene.tab), save: () => Promise.resolve() }}
            requestReview={requestReview}
            listReviewers={listReviewers}
            lookUpGroup={lookUpGroup}
            rotation={{
              load: () => Promise.resolve({}),
              record: () => Promise.resolve({}),
              restore: () => Promise.resolve(),
            }}
            openOptions={() => undefined}
            removeReviewers={(members) =>
              Promise.resolve({
                ok: true,
                outcome: { removed: members, notRequested: [], unconfirmed: [], dropped: [] },
              })
            }
            openRequests={
              new OpenRequestCounter({
                countInTab: countOpenRequests,
                area: { get: () => Promise.resolve({}), set: () => Promise.resolve() },
                queryClient,
              })
            }
            newId={() => "demo"}
            pullRequest={PULL_REQUEST}
          />
        </QueryClientProvider>
      </section>
    </div>,
  );
  await scene.play();
  await settle();
  if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
  document.body.dataset.ready = "true";
};

const root = document.getElementById("root");
const sceneName = location.hash.slice(1);
const scene = scenes[sceneName];
if (root !== null && sceneName === "promo") renderPromo(root);
else if (root !== null && sceneName === "social") void renderScene(root, socialScene, "social");
else if (root !== null && scene !== undefined) void renderScene(root, scene, "store");
