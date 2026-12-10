import {
  COUNT_OPEN_REQUESTS,
  countOpenRequestsMessageSchema,
  LIST_REVIEWERS,
  listReviewersMessageSchema,
  LOOK_UP_GROUP,
  lookUpGroupMessageSchema,
  READ_LAST_REQUEST,
  readLastRequestMessageSchema,
  REMOVE_REVIEWERS,
  removeReviewersMessageSchema,
  REQUEST_REVIEW,
  requestReviewMessageSchema,
  type CountOpenRequestsReply,
  type LastRequest,
  type ListReviewersReply,
  type LookUpGroupReply,
  type ReadLastRequestReply,
  type RemoveReviewersReply,
  type RequestReviewMessage,
  type RequestReviewReply,
} from "../messages";
import { PageCouldNotFinishError, pageMessenger, type PageProtocol } from "../pageMessenger";
import {
  ConversationPageUnreadableError,
  isShowingPullRequest,
  NotSignedInError,
  PullRequestChangedError,
  PullRequestPageMissingError,
  ReviewerFormMissingError,
  ReviewsUnreadableError,
} from "./conversationPage";
import {
  GitHubAnswerError,
  GitHubAnswerUnreadableError,
  isWriteRunning,
  listReviewers,
  lookUpGroup,
  removeReviewersFrom,
  RequestInProgressError,
  requestReviewFrom,
  type GitHubPage,
} from "./githubReviewers";
import { countOpenReviewRequests, SearchAnswerUnreadableError, SearchLimitedError } from "./openRequests";

const EXPECTED_FAILURES = [
  ConversationPageUnreadableError,
  GitHubAnswerError,
  GitHubAnswerUnreadableError,
  NotSignedInError,
  PullRequestChangedError,
  PullRequestPageMissingError,
  RequestInProgressError,
  ReviewerFormMissingError,
  ReviewsUnreadableError,
  SearchAnswerUnreadableError,
  SearchLimitedError,
];

const replyWithExpectedFailure = (error: unknown): { ok: false; error: string } => {
  if (EXPECTED_FAILURES.some((failure) => error instanceof failure)) {
    return { ok: false, error: error instanceof Error ? error.message : String(error) };
  }
  throw error;
};

const handleListReviewers = (page: GitHubPage, message: unknown): Promise<ListReviewersReply> => {
  const parsed = listReviewersMessageSchema.safeParse(message);
  if (!parsed.success) {
    return Promise.resolve({ ok: false, error: "The request did not carry a valid search." });
  }
  page.conversation.enterSession(parsed.data.session);
  return listReviewers(page, parsed.data.query).then(
    (list) => ({ ok: true, ...list }),
    replyWithExpectedFailure,
  );
};

const requestFromThisPullRequest = async (
  page: GitHubPage,
  { pullRequest, members, reRequest }: RequestReviewMessage,
) => {
  if (!isShowingPullRequest(page.doc, pullRequest)) throw new PullRequestChangedError();
  return requestReviewFrom(page, members, reRequest);
};

const lastRequestsByPage = new WeakMap<GitHubPage, Map<string, LastRequest>>();

const lastRequestsOn = (page: GitHubPage): Map<string, LastRequest> => {
  const kept = lastRequestsByPage.get(page) ?? new Map<string, LastRequest>();
  lastRequestsByPage.set(page, kept);
  return kept;
};

const keepLastRequest = (page: GitHubPage, pullRequest: string, request: LastRequest): void => {
  lastRequestsOn(page).set(pullRequest.toLowerCase(), request);
};

const handleRequestReview = (page: GitHubPage, message: unknown): Promise<RequestReviewReply> => {
  const parsed = requestReviewMessageSchema.safeParse(message);
  if (!parsed.success) {
    return Promise.resolve({ ok: false, error: "The request did not carry a valid member list." });
  }
  page.conversation.enterSession(parsed.data.session);
  const started: LastRequest = { members: parsed.data.members, receivedAt: Date.now(), reply: null };
  const refusedBecauseAnotherWriteRuns = isWriteRunning();
  const keepReply = (reply: RequestReviewReply | null) => {
    if (refusedBecauseAnotherWriteRuns) return;
    keepLastRequest(page, parsed.data.pullRequest, { ...started, reply });
  };
  keepReply(null);
  return requestFromThisPullRequest(page, parsed.data)
    .then((outcome): RequestReviewReply => ({ ok: true, outcome }), replyWithExpectedFailure)
    .then(
      (reply) => {
        keepReply(reply);
        return reply;
      },
      (error: unknown) => {
        keepReply({ ok: false, error: new PageCouldNotFinishError(error).message });
        throw error;
      },
    );
};

const handleReadLastRequest = (page: GitHubPage, message: unknown): Promise<ReadLastRequestReply> => {
  const parsed = readLastRequestMessageSchema.safeParse(message);
  if (!parsed.success) {
    return Promise.resolve({ ok: false, error: "The request did not name a pull request." });
  }
  const lastRequest = lastRequestsOn(page).get(parsed.data.pullRequest.toLowerCase()) ?? null;
  return Promise.resolve({ ok: true, lastRequest });
};

const handleCountOpenRequests = (page: GitHubPage, message: unknown): Promise<CountOpenRequestsReply> => {
  const parsed = countOpenRequestsMessageSchema.safeParse(message);
  if (!parsed.success) {
    return Promise.resolve({
      ok: false,
      error: "The request did not carry a person's login.",
      limited: false,
    });
  }
  return countOpenReviewRequests(page, parsed.data.login).then(
    (count) => ({ ok: true, count }),
    (error: unknown) => ({
      ...replyWithExpectedFailure(error),
      limited: error instanceof SearchLimitedError,
    }),
  );
};

const handleLookUpGroup = (page: GitHubPage, message: unknown): Promise<LookUpGroupReply> => {
  const parsed = lookUpGroupMessageSchema.safeParse(message);
  if (!parsed.success) {
    return Promise.resolve({ ok: false, error: "The request did not carry a valid member list." });
  }
  page.conversation.enterSession(parsed.data.session);
  return lookUpGroup(page, parsed.data.members).then(
    (lookup) => ({ ok: true, ...lookup }),
    replyWithExpectedFailure,
  );
};

const removeFromThisPullRequest = async (page: GitHubPage, pullRequest: string, members: string[]) => {
  if (!isShowingPullRequest(page.doc, pullRequest)) throw new PullRequestChangedError();
  return removeReviewersFrom(page, members);
};

const handleRemoveReviewers = (page: GitHubPage, message: unknown): Promise<RemoveReviewersReply> => {
  const parsed = removeReviewersMessageSchema.safeParse(message);
  if (!parsed.success) {
    return Promise.resolve({ ok: false, error: "The request did not carry a valid member list." });
  }
  page.conversation.enterSession(parsed.data.session);
  return removeFromThisPullRequest(page, parsed.data.pullRequest, parsed.data.members).then(
    (outcome) => ({ ok: true, outcome }),
    replyWithExpectedFailure,
  );
};

export const pageHandlers: {
  [Type in keyof PageProtocol]: (
    page: GitHubPage,
    message: unknown,
  ) => Promise<ReturnType<PageProtocol[Type]>>;
} = {
  [REQUEST_REVIEW]: handleRequestReview,
  [LIST_REVIEWERS]: handleListReviewers,
  [COUNT_OPEN_REQUESTS]: handleCountOpenRequests,
  [LOOK_UP_GROUP]: handleLookUpGroup,
  [REMOVE_REVIEWERS]: handleRemoveReviewers,
  [READ_LAST_REQUEST]: handleReadLastRequest,
};

const answerFor =
  <Reply>(page: GitHubPage, handle: (page: GitHubPage, message: unknown) => Promise<Reply>) =>
  ({ data }: { data: unknown }): Promise<Reply> =>
    handle(page, data).catch((error: unknown) => {
      throw new PageCouldNotFinishError(error);
    });

export const listenToPopup = (page: GitHubPage): void => {
  pageMessenger.onMessage(REQUEST_REVIEW, answerFor(page, pageHandlers[REQUEST_REVIEW]));
  pageMessenger.onMessage(LIST_REVIEWERS, answerFor(page, pageHandlers[LIST_REVIEWERS]));
  pageMessenger.onMessage(COUNT_OPEN_REQUESTS, answerFor(page, pageHandlers[COUNT_OPEN_REQUESTS]));
  pageMessenger.onMessage(LOOK_UP_GROUP, answerFor(page, pageHandlers[LOOK_UP_GROUP]));
  pageMessenger.onMessage(REMOVE_REVIEWERS, answerFor(page, pageHandlers[REMOVE_REVIEWERS]));
  pageMessenger.onMessage(READ_LAST_REQUEST, answerFor(page, pageHandlers[READ_LAST_REQUEST]));
};
