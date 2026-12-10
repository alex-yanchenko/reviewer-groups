import type { ReviewLeft, ReviewState } from "../messages";
import { GitHubAnswerError, type GitHubPage } from "./githubPage";

const REVIEWER_FORM = 'form[action$="/review-requests"]';
const SIDEBAR_ITEM = ".discussion-sidebar-item";
const REVIEWER_ROW = "div.d-flex.flex-items-center";
const REVIEWER_NAME = "[data-assignee-name]";
const COPILOT_REVIEWER = '[data-hovercard-type="copilot"]';
const NO_REVIEWS = /\bNo reviews\b/;
const SIGNED_IN_LOGIN = 'meta[name="user-login"]';
const PULL_REQUEST_PATH = /^\/[^/]+\/[^/]+\/pull\/\d+(?=\/|$)/;
const SIGN_IN_FORM = 'form[action="/session"]';
const LOGIN_PATHS: ReadonlySet<string> = new Set(["/login", "/session"]);

export class PullRequestPageMissingError extends Error {
  override readonly name = "PullRequestPageMissingError";
  constructor() {
    super("This tab is not a GitHub pull request.");
  }
}

export class NotSignedInError extends Error {
  override readonly name = "NotSignedInError";
  constructor() {
    super("Sign in to GitHub in this tab to request reviews.");
  }
}

export class ReviewerFormMissingError extends Error {
  override readonly name = "ReviewerFormMissingError";
  constructor() {
    super("Your GitHub account cannot request reviewers on this pull request.");
  }
}

export class ConversationPageUnreadableError extends Error {
  override readonly name = "ConversationPageUnreadableError";
  constructor() {
    super("GitHub's pull request page came back in a shape this extension does not understand.");
  }
}

export interface ReviewerForm {
  element: HTMLFormElement;
  action: URL;
  live: boolean;
}

export const pullRequestPath = (doc: Document): string => {
  const path = PULL_REQUEST_PATH.exec(doc.location.pathname);
  if (path === null) throw new PullRequestPageMissingError();
  return path[0];
};

export class PullRequestChangedError extends Error {
  override readonly name = "PullRequestChangedError";
  constructor() {
    super("This tab now shows a different pull request, so nothing was changed.");
  }
}

const PULL_REQUEST_PARTS = /^\/([^/]+)\/([^/]+)\/pull\/(\d+)$/;

export const isShowingPullRequest = (doc: Document, pullRequest: string): boolean => {
  const [, owner, repo, number] = PULL_REQUEST_PARTS.exec(pullRequestPath(doc)) ?? [];
  return `${owner}/${repo}#${number}`.toLowerCase() === pullRequest.toLowerCase();
};

export const pullRequestUrl = (doc: Document, suffix = "", path = pullRequestPath(doc)): URL =>
  new URL(`${path}${suffix}`, doc.location.origin);

const showsPullRequestPath = (doc: Document, path: string): boolean =>
  PULL_REQUEST_PATH.exec(doc.location.pathname)?.[0].toLowerCase() === path.toLowerCase();

export const landedOnLoginPage = (response: Response): boolean => {
  const url = URL.parse(response.url);
  return url !== null && LOGIN_PATHS.has(url.pathname);
};

export const showsSignInForm = (html: string): boolean =>
  new DOMParser().parseFromString(html, "text/html").querySelector(SIGN_IN_FORM) !== null;

export const readFreshConversation = async ({ doc, fetch }: GitHubPage, path: string): Promise<Document> => {
  const response = await fetch(pullRequestUrl(doc, "", path).href, {
    headers: { Accept: "text/html" },
    credentials: "same-origin",
  });
  if (landedOnLoginPage(response)) throw new NotSignedInError();
  if (!response.ok) throw new GitHubAnswerError(response.status);
  return new DOMParser().parseFromString(await response.text(), "text/html");
};

export const readConversation = async (
  page: GitHubPage,
  path = pullRequestPath(page.doc),
): Promise<Document> => {
  if (page.doc.querySelector(REVIEWER_FORM) !== null) {
    if (!showsPullRequestPath(page.doc, path)) throw new PullRequestChangedError();
    return page.doc;
  }
  const cached = page.conversation.read(path);
  if (cached !== null) return cached;
  const fetched = await readFreshConversation(page, path);
  page.conversation.keep(path, fetched);
  return fetched;
};

const whyTheFormIsMissing = (doc: Document): Error => {
  const login = doc.querySelector(SIGNED_IN_LOGIN);
  if (login === null) return new ConversationPageUnreadableError();
  return login.getAttribute("content") ? new ReviewerFormMissingError() : new NotSignedInError();
};

const postsToThisPullRequest = (page: GitHubPage, action: URL, path: string): boolean =>
  action.origin === page.doc.location.origin &&
  action.pathname.toLowerCase() === pullRequestUrl(page.doc, "/review-requests", path).pathname.toLowerCase();

export const findReviewerForm = (
  page: GitHubPage,
  doc: Document,
  path = pullRequestPath(page.doc),
): ReviewerForm => {
  const element = doc.querySelector<HTMLFormElement>(REVIEWER_FORM);
  if (element === null) throw whyTheFormIsMissing(doc);
  const action = new URL(element.getAttribute("action") ?? "", page.doc.location.origin);
  const live = doc === page.doc;
  if (!postsToThisPullRequest(page, action, path)) {
    throw live ? new PullRequestChangedError() : new ConversationPageUnreadableError();
  }
  return { element, action, live };
};

export const readReviewerForm = async (
  page: GitHubPage,
  path = pullRequestPath(page.doc),
): Promise<ReviewerForm> => findReviewerForm(page, await readConversation(page, path), path);

export const showFreshSidebar = (form: ReviewerForm, html: string): void => {
  if (!form.live) return;
  const fresh = new DOMParser().parseFromString(html, "text/html").querySelector(SIDEBAR_ITEM);
  const current = form.element.closest(SIDEBAR_ITEM);
  if (fresh !== null && current !== null) current.replaceWith(form.element.ownerDocument.adoptNode(fresh));
};

const REVIEW_STATE_TOOLTIPS: [RegExp, ReviewState][] = [
  [/approved these changes/i, "approved"],
  [/requested changes/i, "changesRequested"],
  [/left review comments/i, "commented"],
];

const PENDING_REQUEST_MARKER = /^Awaiting requested review from /i;

const tooltipsOf = (row: Element): string[] =>
  [...row.querySelectorAll("tool-tip")].map((tooltip) => tooltip.textContent?.trim() ?? "");

const reviewStateOf = (row: Element): ReviewState | undefined => {
  const tooltips = tooltipsOf(row);
  return REVIEW_STATE_TOOLTIPS.find(([pattern]) => tooltips.some((text) => pattern.test(text)))?.[1];
};

const showsPendingRequest = (row: Element): boolean =>
  [...row.querySelectorAll("[aria-label]")].some((element) =>
    PENDING_REQUEST_MARKER.test(element.getAttribute("aria-label") ?? ""),
  ) || tooltipsOf(row).some((text) => PENDING_REQUEST_MARKER.test(text));

export class ReviewsUnreadableError extends Error {
  override readonly name = "ReviewsUnreadableError";
  constructor() {
    super("Could not tell who already reviewed; nothing was sent.");
  }
}

const PULL_REQUEST_AUTHOR = ".js-discussion a.author";

export const readAuthor = (doc: Document): string | null => {
  const author = doc.querySelector(PULL_REQUEST_AUTHOR)?.textContent?.trim() ?? "";
  return author.length > 0 ? author : null;
};

const loginIn = (row: Element): string | undefined =>
  [...row.querySelectorAll("a")]
    .map((link) => link.textContent?.trim() ?? "")
    .find((text) => text.length > 0);

const reviewLeftIn = (row: Element): ReviewLeft[] => {
  const login = loginIn(row);
  const reviewState = reviewStateOf(row);
  return login !== undefined && reviewState !== undefined ? [{ login, reviewState }] : [];
};

const reviewersSidebarOf = (doc: Document): Element | null =>
  doc.querySelector(REVIEWER_FORM)?.closest(SIDEBAR_ITEM) ?? null;

const isNestedInAnotherRow = (row: Element, sidebar: Element): boolean => {
  const outer = row.parentElement?.closest(REVIEWER_ROW);
  return outer !== null && outer !== undefined && sidebar.contains(outer);
};

const reviewerRowsIn = (sidebar: Element): Element[] =>
  [...sidebar.querySelectorAll(REVIEWER_ROW)].filter(
    (row) => row.querySelector(REVIEWER_NAME) !== null && !isNestedInAnotherRow(row, sidebar),
  );

const isCopilotNotReviewing = (row: Element): boolean =>
  row.querySelector(COPILOT_REVIEWER) !== null &&
  reviewStateOf(row) === undefined &&
  !showsPendingRequest(row);

const reviewersOf = (sidebar: Element): Element[] =>
  reviewerRowsIn(sidebar).filter((row) => !isCopilotNotReviewing(row));

export const readReviewsLeft = (doc: Document): ReviewLeft[] => {
  const sidebar = reviewersSidebarOf(doc);
  return sidebar === null ? [] : reviewersOf(sidebar).flatMap(reviewLeftIn);
};

const reviewLeftOrPendingIn = (row: Element): ReviewLeft[] => {
  if (showsPendingRequest(row)) return [];
  const review = reviewLeftIn(row);
  if (review.length === 0) throw new ReviewsUnreadableError();
  return review;
};

const saysNoReviews = (sidebar: Element): boolean => NO_REVIEWS.test(sidebar.textContent ?? "");

const everyNamedReviewerHasARow = (sidebar: Element): boolean => {
  const named = sidebar.querySelectorAll(REVIEWER_NAME).length;
  if (named === 0) return saysNoReviews(sidebar);
  return named === reviewerRowsIn(sidebar).length;
};

export const readEveryReviewLeft = (doc: Document): ReviewLeft[] => {
  const sidebar = reviewersSidebarOf(doc);
  if (sidebar === null || !everyNamedReviewerHasARow(sidebar)) throw new ReviewsUnreadableError();
  return reviewersOf(sidebar).flatMap(reviewLeftOrPendingIn);
};

export const readReviewStates = (doc: Document): Map<string, ReviewState> =>
  new Map(readReviewsLeft(doc).map(({ login, reviewState }) => [login.toLowerCase(), reviewState]));
