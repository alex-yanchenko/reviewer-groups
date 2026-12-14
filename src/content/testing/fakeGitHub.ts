import { vi } from "vitest";
import { ConversationCache, type GitHubPage } from "../githubPage";

export interface FakePerson {
  id: number;
  login: string;
  team?: boolean;
  name?: string;
  avatar?: string;
  selected?: boolean;
  disabled?: boolean;
  suggested?: boolean;
  description?: string | null;
}

export interface FakeConversationPage {
  status?: number;
  signedIn?: boolean;
  canRequest?: boolean;
  unreadable?: boolean;
  redirectedToLogin?: boolean;
  reviewerRows?: ReviewerRow[];
  formAction?: string;
  author?: string;
  markup?: ReviewerMarkup;
}

export interface FakeGitHubOptions {
  postStatus?: number;
  postIgnored?: boolean;
  dropsOnPost?: string[];
  searchFiltersRequested?: boolean;
  searchAnswer?: unknown;
  missingAccounts?: string[];
  profileStatus?: number;
  conversation?: FakeConversationPage;
  openRequestCounts?: Record<string, number>;
  searchStatus?: number;
  searchBody?: string;
}

export interface FakeGitHub {
  fetch: ReturnType<typeof vi.fn<typeof fetch>>;
  page: GitHubPage;
  posts: URLSearchParams[];
  profileChecks: string[];
  conversationFetches: () => number;
  requestedLogins: () => string[];
  leaveReview: (row: ReviewerRow) => void;
}

export const PULL_REQUEST_PATH = "/acme/widgets/pull/7";

const REVIEWER_FIELDS = ["reviewer_user_ids[]", "reviewer_team_ids[]"];

const hiddenInput = (doc: Document, name: string, value: string) => {
  const input = doc.createElement("input");
  input.type = "hidden";
  input.name = name;
  input.value = value;
  return input;
};

export interface ReviewerRow {
  login: string;
  tooltips: string[];
  menuIcons?: number;
  pendingMarker?: boolean;
  copilot?: boolean;
  markup?: ReviewerMarkup;
}

export interface ReviewerMarkup {
  rowClass: string;
  nameAttribute: string;
}

const GITHUB_MARKUP: ReviewerMarkup = {
  rowClass: "d-flex flex-items-center mb-2",
  nameAttribute: "data-assignee-name",
};

const COPILOT_REQUEST_TOOLTIP = "Request review from Copilot";

const buildPendingMarker = (doc: Document, login: string) => {
  const button = doc.createElement("button");
  button.type = "button";
  button.id = `awaiting-review-${login}`;
  button.setAttribute("aria-label", `Awaiting requested review from ${login}`);
  return button;
};

const buildTooltip = (doc: Document, text: string) => {
  const tooltip = doc.createElement("tool-tip");
  tooltip.textContent = text;
  return tooltip;
};

const buildStatusIcon = (
  doc: Document,
  { login, tooltips, menuIcons = 0, pendingMarker = false }: ReviewerRow,
) => {
  const status = doc.createElement("span");
  status.className = "reviewers-status-icon v-hidden";
  if (pendingMarker) status.append(buildPendingMarker(doc, login));
  for (let index = 0; index < menuIcons; index += 1) {
    const icon = doc.createElementNS("http://www.w3.org/2000/svg", "svg");
    icon.setAttribute("class", "octicon octicon-check");
    status.append(icon);
  }
  status.append(...tooltips.map((text) => buildTooltip(doc, text)));
  return status;
};

const buildReviewerName = (
  doc: Document,
  { login, copilot = false }: ReviewerRow,
  markup: ReviewerMarkup,
) => {
  const name = doc.createElement("span");
  name.className = "d-flex min-width-0 js-hovercard-left flex-1";
  name.setAttribute(markup.nameAttribute, login);
  if (copilot) name.setAttribute("data-hovercard-type", "copilot");
  else name.setAttribute("data-hovercard-type", "user");
  const avatar = doc.createElement("a");
  avatar.className = "no-underline";
  avatar.href = `/${login}`;
  const link = doc.createElement("a");
  link.className = "assignee Link--primary css-truncate";
  link.href = `/${login}`;
  if (copilot) {
    const icon = doc.createElementNS("http://www.w3.org/2000/svg", "svg");
    icon.setAttribute("class", "octicon octicon-copilot");
    link.append(icon);
  }
  const text = doc.createElement("span");
  text.className = "css-truncate-target";
  text.textContent = login;
  link.append(text);
  name.append(avatar, link);
  return name;
};

const buildCopilotEffortPicker = (doc: Document) => {
  const picker = doc.createElement("div");
  picker.className = "d-flex flex-items-center";
  const effort = doc.createElement("div");
  effort.className = "d-inline-flex flex-items-center";
  effort.textContent = "Medium effort";
  picker.append(effort);
  return picker;
};

const buildReviewerRow = (doc: Document, row: ReviewerRow, markup: ReviewerMarkup) => {
  const rowMarkup = row.markup ?? markup;
  const element = doc.createElement("div");
  element.className = rowMarkup.rowClass;
  element.append(buildReviewerName(doc, row, rowMarkup));
  const notRequestedCopilot = row.copilot === true && row.tooltips.includes(COPILOT_REQUEST_TOOLTIP);
  if (notRequestedCopilot) element.append(...row.tooltips.map((text) => buildTooltip(doc, text)));
  else element.append(buildStatusIcon(doc, row));
  if (row.copilot === true) element.append(buildCopilotEffortPicker(doc));
  return element;
};

const buildNoReviews = (doc: Document) => {
  const empty = doc.createElement("span");
  empty.className = "text-small color-fg-muted";
  empty.textContent = "No reviews";
  return empty;
};

const buildSidebar = (
  doc: Document,
  {
    token,
    staleReviewerIds = [],
    reviewerRows = [],
    formAction = `${PULL_REQUEST_PATH}/review-requests`,
    markup = GITHUB_MARKUP,
  }: {
    token: string;
    staleReviewerIds?: number[];
    reviewerRows?: ReviewerRow[];
    formAction?: string;
    markup?: ReviewerMarkup;
  },
) => {
  const sidebarItem = doc.createElement("div");
  sidebarItem.className = "discussion-sidebar-item js-discussion-sidebar-item";
  const form = doc.createElement("form");
  form.setAttribute("action", formAction);
  form.method = "post";
  const reviewers = doc.createElement("span");
  reviewers.className = "css-truncate";
  reviewers.append(
    ...(reviewerRows.length === 0
      ? [buildNoReviews(doc)]
      : reviewerRows.map((row) => buildReviewerRow(doc, row, markup))),
  );
  form.append(
    hiddenInput(doc, "authenticity_token", token),
    hiddenInput(doc, "partial_last_updated", "1700000000"),
    ...staleReviewerIds.map((id) => hiddenInput(doc, "reviewer_user_ids[]", String(id))),
    hiddenInput(doc, "dummy-field-just-to-avoid-empty-submit", "foo"),
    hiddenInput(doc, "review_effort_level", "medium"),
    reviewers,
  );
  const marker = doc.createElement("span");
  marker.className = "page-sidebar";
  sidebarItem.append(form, marker);
  return sidebarItem;
};

const buildPullRequestHeader = (doc: Document, author: string) => {
  const discussion = doc.createElement("div");
  discussion.className = "js-discussion";
  const link = doc.createElement("a");
  link.className = "author Link--primary";
  link.href = `/${author}`;
  link.textContent = author;
  const laterCommenter = doc.createElement("a");
  laterCommenter.className = "author Link--primary";
  laterCommenter.href = "/grace-ops";
  laterCommenter.textContent = "grace-ops";
  discussion.append(link, " opened this pull request", laterCommenter, " commented");
  return discussion;
};

export const mountPullRequestPage = (
  doc: Document,
  {
    tab = "",
    path = PULL_REQUEST_PATH,
    withForm = true,
    staleReviewerIds = [] as number[],
    reviewerRows = [] as ReviewerRow[],
    author = undefined as string | undefined,
  } = {},
) => {
  window.history.replaceState({}, "", `${path}${tab}`);
  if (author !== undefined) doc.body.append(buildPullRequestHeader(doc, author));
  if (!withForm) return;
  doc.body.append(
    buildSidebar(doc, {
      token: "page-token",
      staleReviewerIds,
      reviewerRows,
      formAction: `${path}/review-requests`,
    }),
  );
};

const buildConversationPage = ({
  signedIn = true,
  canRequest = true,
  unreadable = false,
  reviewerRows = [],
  formAction,
  author,
  markup,
}: FakeConversationPage): string => {
  const doc = document.implementation.createHTMLDocument("Pull request");
  if (!unreadable) {
    const login = doc.createElement("meta");
    login.name = "user-login";
    login.content = signedIn ? "current-user" : "";
    doc.head.append(login);
  }
  if (author !== undefined) doc.body.append(buildPullRequestHeader(doc, author));
  if (signedIn && canRequest && !unreadable) {
    doc.body.append(
      buildSidebar(doc, {
        token: "conversation-token",
        reviewerRows,
        ...(formAction ? { formAction } : {}),
        ...(markup ? { markup } : {}),
      }),
    );
  }
  return doc.documentElement.outerHTML;
};

const entryFor = (person: FakePerson) => ({
  id: person.id,
  type: person.team ? "team" : "user",
  login: person.login,
  name: person.name ?? "",
  avatar: person.avatar ?? `https://avatars.githubusercontent.com/u/${person.id}`,
  selected: person.selected ?? false,
  disabled: person.disabled ?? false,
  ...(person.description === undefined ? {} : { description: person.description }),
});

const matchesQuery = (person: FakePerson, query: string) =>
  query === ""
    ? (person.suggested ?? true)
    : person.login.toLowerCase().includes(query.toLowerCase()) ||
      (person.name ?? "").toLowerCase().includes(query.toLowerCase());

const freshSidebar = (logins: string[]) =>
  `<div class="discussion-sidebar-item js-discussion-sidebar-item"><form action="${PULL_REQUEST_PATH}/review-requests" method="post"><input type="hidden" name="authenticity_token" value="fresh-token"></form><span class="fresh-sidebar">${logins.join(",")}</span></div>`;

const loginRedirect = () => {
  const response = new Response("<html><head></head><body>Sign in</body></html>");
  Object.defineProperty(response, "url", { value: "https://github.com/login?return_to=%2Facme" });
  return response;
};

export const createFakeGitHub = (people: FakePerson[], options: FakeGitHubOptions = {}): FakeGitHub => {
  const posts: URLSearchParams[] = [];
  const requestedLogins = () => people.filter((person) => person.selected).map((person) => person.login);

  const answerSearch = (url: URL) => {
    if (options.searchAnswer !== undefined) return Response.json(options.searchAnswer);
    const query = url.searchParams.get("q") ?? "";
    const alwaysListed = (person: FakePerson) =>
      (person.selected ?? false) && !(options.searchFiltersRequested ?? false);
    const found = people.filter((person) => alwaysListed(person) || matchesQuery(person, query));
    return Response.json({ suggestions: [], users: found.map(entryFor) });
  };

  const answerPost = (body: URLSearchParams) => {
    posts.push(body);
    if (options.postStatus !== undefined) return new Response("", { status: options.postStatus });
    if (!options.postIgnored) {
      const ids = new Set(REVIEWER_FIELDS.flatMap((field) => body.getAll(field)));
      const dropped = new Set(options.dropsOnPost ?? []);
      for (const person of people) person.selected = ids.has(String(person.id)) && !dropped.has(person.login);
    }
    return new Response(freshSidebar(requestedLogins()), { headers: { "content-type": "text/html" } });
  };

  const profileChecks: string[] = [];
  const missing = new Set((options.missingAccounts ?? []).map((login) => login.toLowerCase()));
  const answerProfile = (url: URL) => {
    profileChecks.push(url.pathname);
    if (options.profileStatus !== undefined) return new Response(null, { status: options.profileStatus });
    const login = decodeURIComponent(url.pathname)
      .replace(/^\/orgs\/([^/]+)\/teams\/([^/]+)$/, "$1/$2")
      .replace(/^\/apps\/([^/]+)$/, "$1[bot]")
      .replace(/^\//, "");
    return new Response(null, { status: missing.has(login.toLowerCase()) ? 404 : 200 });
  };

  let conversationFetches = 0;
  const conversation: FakeConversationPage = { ...options.conversation };
  const leaveReview = (row: ReviewerRow) => {
    conversation.reviewerRows = [
      ...(conversation.reviewerRows ?? []).filter((existing) => existing.login !== row.login),
      row,
    ];
  };
  const answerConversation = () => {
    conversationFetches += 1;
    if (conversation.status !== undefined) return new Response("", { status: conversation.status });
    if (conversation.redirectedToLogin) return loginRedirect();
    return new Response(buildConversationPage(conversation), { headers: { "content-type": "text/html" } });
  };

  const answerPullRequestSearch = (url: URL) => {
    if (options.searchStatus !== undefined) return new Response("", { status: options.searchStatus });
    if (options.searchBody !== undefined) return new Response(options.searchBody);
    const login = /review-requested:(\S+)/.exec(url.searchParams.get("q") ?? "")?.[1] ?? "";
    return Response.json({
      payload: { blackbirdSearchRoute: { result_count: options.openRequestCounts?.[login] ?? 0 } },
    });
  };

  const fakeFetch = vi.fn<typeof fetch>((input, init) => {
    const url = new URL(input instanceof Request ? input.url : input, window.location.origin);
    if (init?.method === "POST") {
      const body = init.body instanceof URLSearchParams ? init.body : new URLSearchParams();
      return Promise.resolve(answerPost(body));
    }
    if (init?.method === "HEAD") return Promise.resolve(answerProfile(url));
    if (/^\/acme\/widgets\/pull\/\d+$/.test(url.pathname)) return Promise.resolve(answerConversation());
    if (url.pathname === "/search") return Promise.resolve(answerPullRequestSearch(url));
    return Promise.resolve(answerSearch(url));
  });

  return {
    fetch: fakeFetch,
    page: { doc: document, fetch: fakeFetch, conversation: new ConversationCache() },
    posts,
    profileChecks,
    conversationFetches: () => conversationFetches,
    requestedLogins,
    leaveReview,
  };
};
