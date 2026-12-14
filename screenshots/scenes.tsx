import { createRoot } from "react-dom/client";
import type { Group } from "../src/groups/group";
import type { RequestReviewReply } from "../src/messages";
import { EMPTY_DRAFT, type Draft } from "../src/popup/draft";
import { editOf } from "../src/popup/groupSettings";
import type { PopupTab } from "../src/popup/lastTab";
import { NO_TICKS, type Ticks } from "../src/popup/pullRequestMemory";
import "../src/popup/popup.css";
import {
  FakePopup,
  group,
  PULL_REQUEST,
  settle,
  typeInto,
  waitForButton,
  waitForInput,
  waitForText,
  type Person,
} from "./fakePopup";
import "./scenes.css";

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
  group("web", "Storefront", ["leo-martins", "maya-kowalski", "tomas-marin"], {
    repos: ["northwind/storefront"],
  }),
  group("frontend", "Frontend", ["river-chen", "priya-nair"], { repos: ["northwind/*"] }),
  group("payments", "Payments", ["priya-nair", "sam-okafor", "maya-kowalski"]),
  group("oncall", "On call", ["sam-okafor", "maya-kowalski", "noor-haddad", "leo-martins"]),
  group("mobile", "Mobile", ["maya-kowalski", "noor-haddad", "tomas-marin", "ada-park"]),
  group("data", "Data", ["noor-haddad", "leo-martins"]),
  group("design", "Design", ["river-chen", "priya-nair", "sam-okafor"]),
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

const openRequestsByLogin: Record<string, number> = {
  "river-chen": 2,
  "priya-nair": 5,
  "sam-okafor": 1,
  "maya-kowalski": 3,
  "noor-haddad": 0,
  "leo-martins": 4,
  "tomas-marin": 1,
};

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

const marqueeScene: Scene = {
  ...pickScene,
  title: "Reviewer Groups",
  caption:
    "Request GitHub reviews from saved groups in one click. Everyone is named once, and people who already reviewed are skipped.",
};

const renderScene = async (root: HTMLElement, scene: Scene, layout: "store" | "social" | "marquee") => {
  document.body.classList.add(layout);
  createRoot(root).render(
    <div className="stage">
      <section className="pitch">
        <img src="../public/icons/icon-128.png" alt="" width={72} height={72} />
        <h1>{scene.title}</h1>
        <p>{scene.caption}</p>
        {layout === "social" && <p className="repo">github.com/alex-yanchenko/reviewer-groups</p>}
      </section>
      <section className="window">
        <FakePopup
          pullRequest={PULL_REQUEST}
          people={onThePullRequest}
          stored={{ groups, unreadable: 0, unreadableNames: [] }}
          tab={scene.tab}
          ticks={scene.ticks}
          draft={scene.draft}
          openRequests={openRequestsByLogin}
          requestReview={requestReview}
        />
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
else if (root !== null && sceneName === "marquee") void renderScene(root, marqueeScene, "marquee");
else if (root !== null && scene !== undefined) void renderScene(root, scene, "store");
