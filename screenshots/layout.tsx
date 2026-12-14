import pWaitFor from "p-wait-for";
import { createRoot } from "react-dom/client";
import type { Group } from "../src/groups/group";
import { EMPTY_DRAFT, type Draft } from "../src/popup/draft";
import { editOf } from "../src/popup/groupSettings";
import type { PopupTab } from "../src/popup/lastTab";
import { capPopupAtZoom } from "../src/popup/popupHeight";
import { NO_TICKS, type KeptOutcome, type Ticks } from "../src/popup/pullRequestMemory";
import "../src/popup/popup.css";
import {
  FakePopup,
  group,
  PULL_REQUEST,
  settle,
  typeInto,
  waitForButton,
  waitForElement,
  waitForInput,
  type Person,
  type StoredState,
} from "./fakePopup";

const COLORS = ["#9a6700", "#1a7f37", "#2f81f7", "#bf3989", "#8250df", "#6e40c9", "#0f766e", "#cf222e"];

const PEOPLE_LOGINS = [
  "river-chen",
  "priya-nair",
  "sam-okafor",
  "maya-kowalski",
  "noor-haddad",
  "leo-martins",
  "tomas-marin",
  "ada-park",
  "jun-watanabe",
  "elena-rossi",
  "kofi-mensah",
  "ines-duarte",
  "omar-farouk",
  "lena-fischer",
  "ravi-iyer",
  "sofia-lindqvist",
  "mateo-garcia",
  "hana-sato",
  "yusuf-demir",
  "clara-moreau",
  "diego-alvarez",
  "freya-nilsen",
  "ibrahim-diallo",
  "julia-novak",
  "kenji-mori",
  "lucia-ferreira",
  "nikolai-petrov",
  "olivia-grant",
  "pavel-horak",
  "quinn-oconnor",
  "rosa-mendez",
  "stefan-weber",
  "tara-singh",
  "umar-sheikh",
  "vera-kuznetsova",
];

const TEAM_LOGINS = [
  "northwind/frontend",
  "northwind/payments-platform",
  "northwind/design-systems",
  "northwind/mobile-release",
  "northwind/site-reliability",
];

const nameOf = (login: string) =>
  (login.split("/").at(-1) ?? login)
    .split("-")
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(" ");

const REQUESTED = new Set(["leo-martins", "northwind/frontend"]);
const REVIEWS: Record<string, Person["review"]> = {
  "sam-okafor": "approved",
  "river-chen": "changesRequested",
  "priya-nair": "commented",
  "ines-duarte": "approved",
  "kofi-mensah": "commented",
};

const everyone: Person[] = [...PEOPLE_LOGINS, ...TEAM_LOGINS].map((login, index) => ({
  login,
  name: login.includes("/") ? `${nameOf(login)} team` : nameOf(login),
  color: COLORS[index % COLORS.length] ?? "#57606a",
  ...(REQUESTED.has(login) ? { requested: true } : {}),
  ...(REVIEWS[login] === undefined ? {} : { review: REVIEWS[login] }),
}));

const membersFrom = (start: number, count: number) =>
  Array.from({ length: count }, (_, offset) => PEOPLE_LOGINS[(start + offset) % PEOPLE_LOGINS.length] ?? "");

const LONG_NAMES = [
  "Storefront checkout and payments reviewers",
  "Platform infrastructure on-call rotation",
  "Mobile release captains for iOS and Android",
  "Design systems and accessibility review",
  "Search relevance and ranking specialists",
  "Data platform pipelines and warehouse owners",
  "Security review for authentication changes",
  "Documentation and developer experience",
  "Frontend performance and bundle size watchers",
  "Internationalisation and localisation reviewers",
  "Billing, invoices and tax calculation owners",
  "Site reliability and incident follow-ups",
  "Growth experiments and feature flag owners",
  "API gateway and public contract reviewers",
  "Notifications, email and push delivery",
  "Warehouse fulfilment and shipping integrations",
  "Customer support tooling and admin console",
  "Machine learning recommendations reviewers",
  "Legal, privacy and data retention checks",
  "Release engineering and build pipeline owners",
];

const manyGroups: Group[] = LONG_NAMES.map((name, index) =>
  group(`group-${index}`, name, [...membersFrom(index * 3, 6), ...(index % 4 === 0 ? TEAM_LOGINS : [])], {
    ...(index % 3 === 0 ? { ask: 2 } : {}),
    ...(index < 6 ? { repos: ["northwind/storefront"] } : {}),
  }),
);

const stored = (groups: Group[], unreadable = 0): StoredState => ({
  groups,
  unreadable,
  unreadableNames: Array.from({ length: unreadable }, (_, index) => `group:lost-${index}`),
});

const heavyOutcome: KeptOutcome = {
  message: {
    headline:
      "Requested maya-kowalski, noor-haddad, tomas-marin, ada-park, jun-watanabe, elena-rossi, omar-farouk and lena-fischer from 8 groups. Skipped priya-nair, sam-okafor and kofi-mensah, who already reviewed.",
    details: everyone
      .map(({ login }) => `${login}: requested from Storefront checkout and payments reviewers`)
      .join(". "),
    tone: "done",
    removable: membersFrom(3, 8),
  },
  askedBefore: {},
  sending: null,
};

const tickedGroups = manyGroups.slice(0, 12).map(({ id }) => id);

const ordinaryNewGroup: Draft = {
  editing: {
    groupId: null,
    name: "",
    members: ["maya-kowalski", "sofia-lindqvist", "northwind/payments-platform"],
    ask: "",
    repos: "",
    fromTicks: false,
  },
};

const newGroupWithRepositories: Draft = {
  editing: {
    groupId: null,
    name: "",
    members: ["maya-kowalski", "sofia-lindqvist", "northwind/payments-platform"],
    ask: "",
    repos: "northwind/search-service, acme/billing",
    fromTicks: false,
  },
};

const storefrontCheckout = group(
  "storefront-checkout",
  "Storefront checkout",
  ["river-chen", "priya-nair", "sam-okafor", "maya-kowalski"],
  { repos: [] },
);

const ownersEditorDraft: Draft = { editing: editOf(storefrontCheckout) };

const SUGGESTIONS = '[aria-label="Repository suggestions"]';

const moreOptions = () => waitForElement<HTMLDetailsElement>(".more-options");

const openMoreOptions = async () => {
  const details = await moreOptions();
  if (!details.open) details.querySelector("summary")?.click();
  await settle();
};

const popupHeightNow = () =>
  Math.round(document.querySelector(".popup")?.getBoundingClientRect().height ?? 0);

const askChoice = async (label: "Everyone" | "Some") => {
  const radios = [...(await moreOptions()).querySelectorAll<HTMLInputElement>('input[type="radio"]')];
  radios.find((radio) => radio.parentElement?.textContent?.trim() === label)?.click();
  await settle();
};

const askToggle = { before: 0, afterSome: 0, afterEveryone: 0 };

const searchPeopleFor = async (text: string, nowGone: string) => {
  typeInto(await waitForInput("Search people"), text);
  await pWaitFor(() => document.querySelector(`.people > li[aria-label="${nowGone}"]`) === null, {
    interval: 20,
    timeout: 3000,
  });
  await settle();
};

const openStripDetails = async () => {
  const summary = await waitForElement<HTMLElement>(".strip-more summary");
  summary.click();
};

interface View {
  pullRequest: string | null;
  stored: StoredState;
  tab: PopupTab;
  ticks: Ticks;
  draft: Draft;
  outcome?: KeptOutcome;
  recentRepositories?: string[];
  listError?: string;
  footerButton?: true;
  sendsForever?: true;
  fitsWithoutScrolling?: true;
  fitsWithoutScrollingAtCaps?: readonly number[];
  verify?: () => string[];
  ready: () => Promise<unknown>;
  play?: () => Promise<unknown>;
}

const onPullRequest = { pullRequest: PULL_REQUEST, draft: EMPTY_DRAFT } as const;

const views: Record<string, View> = {
  "groups-tab": {
    ...onPullRequest,
    stored: stored(manyGroups),
    tab: "groups",
    ticks: { ...NO_TICKS, groups: tickedGroups, people: ["sam-okafor", "river-chen", "priya-nair"] },
    outcome: heavyOutcome,
    footerButton: true,
    ready: () => waitForElement(".footer .btn-primary"),
    play: openStripDetails,
  },
  "people-tab": {
    ...onPullRequest,
    stored: stored(manyGroups),
    tab: "people",
    ticks: { ...NO_TICKS, people: membersFrom(0, 20) },
    outcome: heavyOutcome,
    footerButton: true,
    ready: () => waitForElement('li[aria-label="vera-kuznetsova"]'),
    play: openStripDetails,
  },
  "first-run-on-pull-request": {
    ...onPullRequest,
    stored: stored([]),
    tab: "groups",
    ticks: NO_TICKS,
    footerButton: true,
    ready: () => waitForButton("Save as group"),
  },
  "first-run-search-with-few-results": {
    ...onPullRequest,
    stored: stored([]),
    tab: "groups",
    ticks: { ...NO_TICKS, people: ["priya-nair", "river-chen"] },
    footerButton: true,
    ready: () => waitForButton("Save as group"),
    play: () => searchPeopleFor("nair", "vera-kuznetsova"),
  },
  "first-run-off-pull-request": {
    pullRequest: null,
    draft: EMPTY_DRAFT,
    stored: stored([]),
    tab: "groups",
    ticks: NO_TICKS,
    ready: () => waitForButton("New group"),
  },
  "group-editor": {
    ...onPullRequest,
    stored: stored(manyGroups),
    tab: "groups",
    ticks: NO_TICKS,
    draft: {
      editing: editOf({ ...(manyGroups[0] ?? group("g", "G", [])), members: membersFrom(20, 15), ask: 3 }),
    },
    ready: () => waitForInput("Add people"),
    play: async () => {
      typeInto(await waitForInput("Add people"), "a");
      await waitForElement('[aria-label="People found"] li:nth-child(15)');
    },
  },
  "editor-new-group-with-options-open": {
    ...onPullRequest,
    stored: stored(manyGroups),
    tab: "groups",
    ticks: NO_TICKS,
    draft: ordinaryNewGroup,
    fitsWithoutScrolling: true,
    ready: () => waitForInput("Add people"),
    play: openMoreOptions,
  },
  "editor-repository-suggestions-open": {
    ...onPullRequest,
    stored: stored(manyGroups),
    tab: "groups",
    ticks: NO_TICKS,
    draft: newGroupWithRepositories,
    ready: () => waitForInput("Add people"),
    play: async () => {
      await openMoreOptions();
      const field = await waitForElement<HTMLInputElement>(".option-field input");
      field.focus();
      field.dispatchEvent(new FocusEvent("focusin", { bubbles: true }));
      await waitForElement(`${SUGGESTIONS} li:nth-child(4)`);
    },
    verify: () => [
      ...(document.querySelector(SUGGESTIONS) === null ? ["the repository suggestion list is not open"] : []),
      ...(document.querySelector(`.scroll ${SUGGESTIONS}`) === null
        ? []
        : ["the repository suggestion list is inside the editor's scroll area"]),
    ],
  },
  "editor-four-members-with-suggestions-open-after-a-request": {
    ...onPullRequest,
    stored: stored([storefrontCheckout]),
    tab: "groups",
    ticks: NO_TICKS,
    draft: ownersEditorDraft,
    outcome: heavyOutcome,
    recentRepositories: [],
    fitsWithoutScrollingAtCaps: [600, 480, 400],
    ready: () => waitForInput("Add people"),
    play: async () => {
      await openMoreOptions();
      const field = await waitForElement<HTMLInputElement>(".option-field input");
      field.focus();
      field.dispatchEvent(new FocusEvent("focusin", { bubbles: true }));
      await waitForElement(`${SUGGESTIONS} li:nth-child(2)`);
    },
    verify: () => [
      ...(document.querySelectorAll(`${SUGGESTIONS} li`).length === 2
        ? []
        : ["the repository suggestions do not list exactly 2 items"]),
      ...(document.querySelector(`.popup ${SUGGESTIONS}`) === null
        ? []
        : ["the repository suggestion list is inside the popup's flow"]),
      ...(document.querySelector(".popup .strip") === null ? [] : ["the message strip shows while editing"]),
    ],
  },
  "editor-ask-some-then-everyone": {
    ...onPullRequest,
    stored: stored(manyGroups),
    tab: "groups",
    ticks: NO_TICKS,
    draft: ordinaryNewGroup,
    ready: () => waitForInput("Add people"),
    play: async () => {
      await openMoreOptions();
      askToggle.before = popupHeightNow();
      await askChoice("Some");
      askToggle.afterSome = popupHeightNow();
      await askChoice("Everyone");
      askToggle.afterEveryone = popupHeightNow();
    },
    verify: () => [
      ...(document.querySelector<HTMLDetailsElement>(".more-options")?.open === true
        ? []
        : ["More options closed after Ask went from Some back to Everyone"]),
      ...(askToggle.afterSome === askToggle.before && askToggle.afterEveryone === askToggle.before
        ? []
        : [
            `the popup went from ${askToggle.before}px to ${askToggle.afterSome}px on Some and ${askToggle.afterEveryone}px on Everyone, with the learned cap at "${document.documentElement.style.getPropertyValue("--popup-max-height")}"`,
          ]),
    ],
  },
  "off-pull-request": {
    pullRequest: null,
    draft: EMPTY_DRAFT,
    stored: stored(manyGroups, 3),
    tab: "groups",
    ticks: NO_TICKS,
    ready: () => waitForElement(".strip"),
  },
  loading: {
    ...onPullRequest,
    stored: "loading",
    tab: "groups",
    ticks: NO_TICKS,
    ready: () => waitForElement("main.popup"),
  },
  "not-signed-in": {
    ...onPullRequest,
    stored: stored(manyGroups),
    tab: "groups",
    ticks: { ...NO_TICKS, groups: tickedGroups.slice(0, 4) },
    listError: "Sign in to GitHub in this tab to request reviews.",
    footerButton: true,
    ready: () => waitForElement(".footer .btn-primary"),
  },
  "sending-to-long-named-groups": {
    ...onPullRequest,
    stored: stored(manyGroups),
    tab: "groups",
    ticks: { ...NO_TICKS, groups: tickedGroups.slice(1, 6) },
    sendsForever: true,
    ready: () => waitForElement(".footer .btn-primary"),
    play: async () => {
      (await waitForElement<HTMLButtonElement>(".footer .btn-primary")).click();
      await waitForElement(".strip-running");
    },
  },
  "storage-error": {
    ...onPullRequest,
    stored: "unloadable",
    tab: "groups",
    ticks: NO_TICKS,
    ready: () => waitForElement(".problem"),
  },
  "menu-on-a-long-list": {
    ...onPullRequest,
    stored: stored(manyGroups),
    tab: "groups",
    ticks: NO_TICKS,
    ready: () => waitForElement(".footer"),
    play: async () => {
      const listBottom = (await waitForElement(".scroll")).getBoundingClientRect().bottom;
      const rows = [...document.querySelectorAll<HTMLElement>(".scroll .row")];
      const lastVisible = rows.filter((row) => row.getBoundingClientRect().bottom <= listBottom).at(-1);
      lastVisible?.querySelector<HTMLButtonElement>(".row-dots")?.click();
      await waitForElement('[role="menu"]');
    },
  },
  "menu-on-a-short-list": {
    ...onPullRequest,
    stored: stored(manyGroups.slice(6, 8)),
    tab: "groups",
    ticks: NO_TICKS,
    ready: () => waitForElement(".footer"),
    play: async () => {
      const rows = [...document.querySelectorAll<HTMLElement>(".scroll .row")];
      rows.at(-1)?.querySelector<HTMLButtonElement>(".row-dots")?.click();
      await waitForElement('[role="menu"]');
    },
  },
};

const describe = (element: Element) => {
  const label = element.getAttribute("aria-label");
  const classes = [...element.classList].map((name) => `.${name}`).join("");
  return `${element.tagName.toLowerCase()}${classes}${label === null ? "" : `[aria-label="${label}"]`}`;
};

const scrollsVertically = (element: Element) =>
  ["auto", "scroll"].includes(getComputedStyle(element).overflowY);

const overflows = (element: Element) => element.scrollHeight > element.clientHeight + 1;

const FIXED_PARTS = [
  ".header",
  ".tabs",
  ".strip",
  ".footer",
  ".banner",
  'input[aria-label="Filter groups"]',
  'input[aria-label="Search people"]',
];

interface LayoutReport {
  view: string;
  windowHeight: number;
  documentHeight: number;
  popupHeight: number;
  naturalHeight: number;
  scrollAreas: string[];
  problems: string[];
}

const naturalHeightOf = (popup: Element, scrollAreas: Element[]) =>
  popup.getBoundingClientRect().height +
  scrollAreas.reduce((hidden, area) => hidden + area.scrollHeight - area.clientHeight, 0);

const layoutPartsOf = (container: Element): Element[] =>
  [...container.children].flatMap((child) =>
    getComputedStyle(child).display === "contents" ? layoutPartsOf(child) : [child],
  );

const isOnScreen = (element: Element) => {
  const rect = element.getBoundingClientRect();
  if (rect.top < 0 || rect.bottom > window.innerHeight + 0.5) return false;
  const hit = document.elementFromPoint(rect.left + rect.width / 2, rect.top + rect.height / 2);
  return hit !== null && (element.contains(hit) || hit.closest(".menu") !== null);
};

const pageScrollProblems = (page: Element): string[] => [
  ...(page.scrollHeight > window.innerHeight
    ? [`the page scrolls: its content is ${page.scrollHeight}px in a ${window.innerHeight}px popup`]
    : []),
  ...(page.scrollWidth > window.innerWidth
    ? [`the page scrolls sideways: ${page.scrollWidth}px in ${window.innerWidth}px`]
    : []),
];

const widestIn = (area: Element) =>
  [...area.querySelectorAll("*")].reduce<Element>(
    (widest, element) =>
      element.getBoundingClientRect().right > widest.getBoundingClientRect().right ? element : widest,
    area,
  );

const scrollAreaProblems = (scrollAreas: Element[]): string[] => {
  const overflowing = scrollAreas.filter(overflows);
  const sideways = scrollAreas.filter((area) => area.scrollWidth > area.clientWidth + 1);
  return [
    ...sideways.map(
      (area) =>
        `${describe(area)} scrolls sideways by ${area.scrollWidth - area.clientWidth}px, widest: ${describe(widestIn(area))}`,
    ),
    ...(scrollAreas.length > 1
      ? [`${scrollAreas.length} scroll areas: ${scrollAreas.map(describe).join(", ")}`]
      : []),
    ...(overflowing.length > 1
      ? [`${overflowing.length} scroll areas overflow: ${overflowing.map(describe).join(", ")}`]
      : []),
  ];
};

const insideAnother = (scrollAreas: Element[], element: Element) =>
  scrollAreas.some((area) => area !== element && area.contains(element));

const fixedPartProblems = (inside: Element[], scrollAreas: Element[]): string[] =>
  inside
    .filter((element) => FIXED_PARTS.some((selector) => element.matches(selector)))
    .flatMap((part) => {
      if (insideAnother(scrollAreas, part)) return [`${describe(part)} scrolls with the list`];
      return isOnScreen(part) ? [] : [`${describe(part)} is not fully on screen`];
    });

const lowestEdgeIn = (part: Element) =>
  Math.max(...[...part.querySelectorAll("*")].map((child) => child.getBoundingClientRect().bottom));

const stackingProblems = (parts: Element[], scrollAreas: Element[]): string[] =>
  parts.flatMap((part, index) => {
    const next = parts[index + 1];
    const bottom = part.getBoundingClientRect().bottom;
    const overlap =
      next !== undefined && bottom > next.getBoundingClientRect().top + 0.5
        ? [`${describe(part)} overlaps ${describe(next)}`]
        : [];
    const spill = scrollAreas.includes(part) ? bottom : lowestEdgeIn(part);
    const cut =
      spill > bottom + 1 ? [`${describe(part)} cuts off ${Math.round(spill - bottom)}px of its content`] : [];
    return [...overlap, ...cut];
  });

const popupEdgeProblems = (popup: Element, inside: Element[], scrollAreas: Element[]): string[] => {
  const popupBottom = popup.getBoundingClientRect().bottom;
  const cutOff = inside.filter(
    (element) =>
      !insideAnother(scrollAreas, element) &&
      element.getClientRects().length > 0 &&
      element.getBoundingClientRect().bottom > popupBottom + 1,
  );
  const blankBelow = document.documentElement.getBoundingClientRect().bottom - popupBottom;
  return [
    ...(cutOff.length > 0
      ? [`cut off at the popup's bottom edge: ${cutOff.slice(0, 3).map(describe).join(", ")}`]
      : []),
    ...(blankBelow > 1 ? [`${Math.round(blankBelow)}px of blank page under the popup`] : []),
  ];
};

const menuAndFooterProblems = (popup: Element, expectsFooterButton: boolean): string[] => {
  const menu = document.querySelector('.menu[role="menu"]');
  const footerButton = popup.querySelector(".footer .btn-primary");
  return [
    ...(menu !== null && !isOnScreen(menu) ? ["the open menu is not fully on screen"] : []),
    ...(expectsFooterButton && footerButton === null ? ["the footer has no primary button"] : []),
    ...(footerButton !== null && !isOnScreen(footerButton)
      ? [`the footer's "${footerButton.textContent}" button is not on screen`]
      : []),
  ];
};

const shortOfItsContentProblems = (popup: Element, scrollAreas: Element[]): string[] => {
  const allowed = CHROME_POPUP_LIMIT_PX / zoomOfThisRender();
  const content = Math.round(naturalHeightOf(popup, scrollAreas));
  const height = Math.round(popup.getBoundingClientRect().height);
  const shouldBe = Math.min(content, Math.floor(allowed));
  return height < shouldBe - 1
    ? [
        `the popup is ${height}px while its content needs ${content}px and Chrome allows ${Math.floor(allowed)}px`,
      ]
    : [];
};

const measureLayout = (view: string, expectsFooterButton: boolean): LayoutReport => {
  const page = document.scrollingElement ?? document.documentElement;
  const popup = document.querySelector("main.popup");
  const inside = popup === null ? [] : [...popup.querySelectorAll("*")];
  const scrollAreas = inside.filter(scrollsVertically);
  const problems = [
    ...pageScrollProblems(page),
    ...(popup === null
      ? ["no main.popup on the page"]
      : [
          ...scrollAreaProblems(scrollAreas),
          ...fixedPartProblems(inside, scrollAreas),
          ...stackingProblems(layoutPartsOf(popup), scrollAreas),
          ...popupEdgeProblems(popup, inside, scrollAreas),
          ...menuAndFooterProblems(popup, expectsFooterButton),
          ...shortOfItsContentProblems(popup, scrollAreas),
        ]),
  ];
  return {
    view,
    windowHeight: window.innerHeight,
    documentHeight: page.scrollHeight,
    popupHeight: Math.round(popup?.getBoundingClientRect().height ?? 0),
    naturalHeight: Math.round(popup === null ? 0 : naturalHeightOf(popup, scrollAreas)),
    scrollAreas: scrollAreas.map(describe),
    problems,
  };
};

const viewProblems = (view: View): string[] => {
  const scrolling = [...document.querySelectorAll(".popup *")].filter(
    (element) => scrollsVertically(element) && overflows(element),
  );
  const cap = Math.round(CHROME_POPUP_LIMIT_PX / zoomOfThisRender());
  const mustFit =
    view.fitsWithoutScrolling === true || view.fitsWithoutScrollingAtCaps?.includes(cap) === true;
  return [
    ...(mustFit && scrolling.length > 0
      ? [`${scrolling.map(describe).join(", ")} scrolls, and this view must fit without any`]
      : []),
    ...(view.verify?.() ?? []),
  ];
};

const publish = (report: unknown) => {
  const result = document.createElement("script");
  result.type = "application/json";
  result.id = "layout-report";
  result.textContent = JSON.stringify(report);
  document.head.append(result);
};

const CHROME_POPUP_LIMIT_PX = 600;

const zoomOfThisRender = (): number =>
  CHROME_POPUP_LIMIT_PX / Number(new URLSearchParams(location.search).get("cap") ?? CHROME_POPUP_LIMIT_PX);

const run = async (root: HTMLElement, name: string, view: View) => {
  capPopupAtZoom(document.documentElement, zoomOfThisRender());
  createRoot(root).render(
    <FakePopup
      pullRequest={view.pullRequest}
      people={everyone}
      stored={view.stored}
      tab={view.tab}
      ticks={view.ticks}
      draft={view.draft}
      {...(view.outcome === undefined ? {} : { outcome: view.outcome })}
      {...(view.recentRepositories === undefined ? {} : { recentRepositories: view.recentRepositories })}
      {...(view.listError === undefined ? {} : { listError: view.listError })}
      {...(view.sendsForever === true ? { requestReview: () => new Promise<never>(() => undefined) } : {})}
    />,
  );
  await view.ready();
  await settle();
  if (view.play !== undefined) {
    await view.play();
    await settle();
  }
  const report = measureLayout(name, view.footerButton === true);
  publish({ ...report, problems: [...report.problems, ...viewProblems(view)] });
};

const root = document.getElementById("root");
const name = new URLSearchParams(location.search).get("view") ?? "";
const view = views[name];
if (root !== null && view !== undefined) {
  run(root, name, view).catch((error: unknown) => publish({ view: name, problems: [String(error)] }));
} else if (name === "") {
  publish({ views: Object.keys(views) });
}
