import { keepPreviousData, useQuery, useQueryClient, type QueryClient } from "@tanstack/react-query";
import { useCallback, useEffect, useState } from "react";
import type { ListReviewersReply, ReviewedPerson, ReviewerCandidate } from "../messages";
import { reviewsFrom, type PullRequestReviews } from "./groupHints";
import { REVIEWER_LIST } from "./reviewerListCache";

export type Reviewers =
  | { state: "absent" }
  | { state: "loading" }
  | {
      state: "ready";
      query: string;
      candidates: ReviewerCandidate[];
      reviewed: ReviewedPerson[];
      problem: string;
    }
  | { state: "failed"; error: string };

interface ReviewerListing {
  query: string;
  candidates: ReviewerCandidate[];
  reviewed: ReviewedPerson[];
}

export const REFRESH_FAILED_NOTE = "Could not refresh; showing what GitHub said earlier";

export type Refresh = "idle" | "updating" | "failed";

const SEARCH_DEBOUNCE_MS = 250;

class ReviewerListUnreadableError extends Error {
  override readonly name = "ReviewerListUnreadableError";
}

const problemWith = (error: Error | null, query: string, shown: ReviewerListing | undefined): string => {
  if (error === null) return "";
  return query === "" && shown !== undefined ? REFRESH_FAILED_NOTE : error.message;
};

const useSettledSearch = (search: string): string => {
  const [settled, setSettled] = useState(search.trim());
  useEffect(() => {
    const query = search.trim();
    const timer = setTimeout(() => setSettled(query), query === "" ? 0 : SEARCH_DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [search]);
  return settled;
};

const lastListing = (queryClient: QueryClient, pullRequest: string | null): ReviewerListing | undefined => {
  const [latest] = queryClient
    .getQueryCache()
    .findAll({ queryKey: [REVIEWER_LIST, pullRequest], predicate: (query) => query.state.data !== undefined })
    .sort((a, b) => b.state.dataUpdatedAt - a.state.dataUpdatedAt);
  return latest === undefined ? undefined : queryClient.getQueryData<ReviewerListing>(latest.queryKey);
};

export const useReviewerList = ({
  listReviewers,
  pullRequest,
  search,
  ready,
  onFound,
}: {
  listReviewers: (query: string) => Promise<ListReviewersReply>;
  pullRequest: string | null;
  search: string;
  ready: boolean;
  onFound: (candidates: ReviewerCandidate[]) => void;
}) => {
  const queryClient = useQueryClient();
  const query = useSettledSearch(search);
  const listingFor = (listed: string) => ({
    queryKey: [REVIEWER_LIST, pullRequest, listed],
    queryFn: async ({ signal }: { signal: AbortSignal }): Promise<ReviewerListing> => {
      const reply = await listReviewers(listed);
      if (!reply.ok) throw new ReviewerListUnreadableError(reply.error);
      if (!signal.aborted) onFound(reply.candidates);
      return { query: listed, candidates: reply.candidates, reviewed: reply.reviewed };
    },
    enabled: pullRequest !== null && ready,
  });
  const listed = useQuery({ ...listingFor(query), placeholderData: keepPreviousData });
  const onThePullRequest = useQuery(listingFor(""));

  const listing = listed.data ?? lastListing(queryClient, pullRequest);
  const reviewers: Reviewers =
    listing !== undefined
      ? { state: "ready", ...listing, problem: problemWith(listed.error, query, listed.data) }
      : listed.error !== null
        ? { state: "failed", error: listed.error.message }
        : { state: pullRequest ? "loading" : "absent" };
  const reviews: PullRequestReviews | null =
    onThePullRequest.data === undefined ? null : reviewsFrom(onThePullRequest.data);

  const refresh: Refresh =
    onThePullRequest.data === undefined
      ? "idle"
      : onThePullRequest.isFetching
        ? "updating"
        : onThePullRequest.isError
          ? "failed"
          : "idle";

  const readAgain = useCallback(
    () => void queryClient.invalidateQueries({ queryKey: [REVIEWER_LIST] }),
    [queryClient],
  );

  return { reviewers, reviews, refresh, readAgain };
};
