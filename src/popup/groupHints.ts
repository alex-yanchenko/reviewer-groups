import type { Group } from "../groups/group";
import type { ReviewedPerson, ReviewerCandidate, ReviewLeft, ReviewState } from "../messages";
import { asksSome } from "./askGroup";
import { isTicked } from "./selection";

export interface PullRequestReviews {
  requested: string[];
  reviewed: ReviewLeft[];
}

export const NO_REVIEWS: PullRequestReviews = { requested: [], reviewed: [] };

export const reviewsFrom = ({
  candidates,
  reviewed,
}: {
  candidates: Pick<ReviewerCandidate, "login" | "requested">[];
  reviewed: ReviewedPerson[];
}): PullRequestReviews => ({
  requested: candidates.filter((candidate) => candidate.requested).map((candidate) => candidate.login),
  reviewed: reviewed
    .filter((person) => !person.requested)
    .map(({ login, reviewState }) => ({ login, reviewState })),
});

const sameLogin = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();

export const reviewOf = (reviews: PullRequestReviews, login: string): ReviewLeft | undefined =>
  isTicked(reviews.requested, login)
    ? undefined
    : reviews.reviewed.find((review) => sameLogin(review.login, login));

export interface GroupStanding {
  requested: string[];
  reviewed: ReviewLeft[];
  wouldAsk: number;
  onIt: boolean;
}

export const standingOf = (group: Group, reviews: PullRequestReviews): GroupStanding => {
  const requested = group.members.filter((member) => isTicked(reviews.requested, member));
  const reviewed = group.members.flatMap((member) => {
    const review = reviewOf(reviews, member);
    return review === undefined ? [] : [{ login: member, reviewState: review.reviewState }];
  });
  const free = group.members.length - requested.length - reviewed.length;
  const room = asksSome(group) ? Math.max(0, (group.ask ?? 0) - requested.length) : free;
  const wouldAsk = Math.min(room, free);
  return { requested, reviewed, wouldAsk, onIt: wouldAsk === 0 };
};

export type GroupHint =
  | { kind: "reviewed"; count: number; reviewState: ReviewState }
  | { kind: "requested"; count: number }
  | { kind: "none" };

export const hintFor = ({ requested, reviewed, onIt }: GroupStanding): GroupHint => {
  const [firstReview] = reviewed;
  if (onIt) return { kind: "none" };
  if (firstReview !== undefined) {
    return { kind: "reviewed", count: reviewed.length, reviewState: firstReview.reviewState };
  }
  return requested.length > 0 ? { kind: "requested", count: requested.length } : { kind: "none" };
};

export const describeHint = (hint: GroupHint): string => {
  if (hint.kind === "none") return "";
  return `${hint.count} ${hint.kind === "reviewed" ? "reviewed" : "requested"}`;
};

export const countLabel = (group: Group): { text: string; title: string; name: string } =>
  asksSome(group)
    ? {
        text: `${group.ask}/${group.members.length}`,
        title: `Asks ${group.ask} of ${group.members.length}`,
        name: `${group.ask} of ${group.members.length} asked`,
      }
    : {
        text: String(group.members.length),
        title: group.members.length === 1 ? "1 member" : `${group.members.length} members`,
        name: group.members.length === 1 ? "1 person" : `${group.members.length} people`,
      };
