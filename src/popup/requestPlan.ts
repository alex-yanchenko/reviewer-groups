import type { Group } from "../groups/group";
import {
  describeOutcomeProblems,
  describeReviewLeft,
  joinSentences,
  listSentence,
  type LookUpGroupReply,
  type ReviewLeft,
  type ReviewRequestOutcome,
} from "../messages";
import { asksSome, pickFromGroup, type PickDependencies, type PickedReviewer } from "./askGroup";
import { reviewOf, type PullRequestReviews } from "./groupHints";
import { isTicked } from "./selection";

export interface Selection {
  groups: Group[];
  people: string[];
}

export interface AskRoom {
  group: Group;
  room: number;
}

export interface SelectionPlan {
  fixedNew: string[];
  alreadyRequested: string[];
  reviewed: ReviewLeft[];
  reRequestedByName: ReviewLeft[];
  asks: AskRoom[];
}

const uniqueLogins = (logins: readonly string[]): string[] =>
  logins.reduce<string[]>((kept, login) => (isTicked(kept, login) ? kept : [...kept, login]), []);

const fixedMembers = ({ groups, people }: Selection): string[] =>
  uniqueLogins([...groups.filter((group) => !asksSome(group)).flatMap((group) => group.members), ...people]);

const askRoom = (group: Group, reviews: PullRequestReviews, fixedNew: readonly string[]): AskRoom[] => {
  const requested = group.members.filter((member) => isTicked(reviews.requested, member)).length;
  const eligible = group.members.filter(
    (member) => !isTicked(reviews.requested, member) && reviewOf(reviews, member) === undefined,
  );
  const going = eligible.filter((member) => isTicked(fixedNew, member)).length;
  const room = Math.min(Math.max(0, (group.ask ?? 0) - requested - going), eligible.length - going);
  return room > 0 ? [{ group, room }] : [];
};

export const planSelection = (selection: Selection, reviews: PullRequestReviews): SelectionPlan => {
  const fixed = fixedMembers(selection);
  const isRequested = (login: string) => isTicked(reviews.requested, login);
  const fixedNew = fixed.filter((login) => !isRequested(login) && reviewOf(reviews, login) === undefined);
  const everyone = uniqueLogins([...selection.groups.flatMap((group) => group.members), ...selection.people]);
  const reviewsOf = (logins: readonly string[]): ReviewLeft[] =>
    logins.flatMap((login) => {
      const review = reviewOf(reviews, login);
      return review === undefined ? [] : [{ login, reviewState: review.reviewState }];
    });
  return {
    fixedNew,
    alreadyRequested: fixed.filter(isRequested),
    reviewed: reviewsOf(everyone),
    reRequestedByName: reviewsOf(uniqueLogins(selection.people)),
    asks: selection.groups.filter(asksSome).flatMap((group) => askRoom(group, reviews, fixedNew)),
  };
};

export const reRequestChoices = ({ reviewed, reRequestedByName }: SelectionPlan) => {
  const byName = reRequestedByName.map(({ login }) => login);
  const toChoose = reviewed.filter(({ login }) => !isTicked(byName, login));
  return {
    others: toChoose.filter((review) => review.reviewState !== "approved"),
    approvers: toChoose.filter((review) => review.reviewState === "approved"),
  };
};

export const requestCount = (plan: SelectionPlan, reRequest: readonly string[]): number =>
  plan.fixedNew.length +
  plan.asks.reduce((total, { room }) => total + room, 0) +
  plan.reRequestedByName.length +
  reRequest.length;

const countOf = (count: number, one: string, many: string) => `${count} ${count === 1 ? one : many}`;

export const describeSelection = ({ groups, people }: Selection): string => {
  if (people.length === 0) return groups.map((group) => group.name).join(" + ");
  const peopleCount = countOf(people.length, "person", "people");
  return groups.length === 0 ? peopleCount : `${countOf(groups.length, "group", "groups")} + ${peopleCount}`;
};

export interface AskPick {
  groupName: string;
  wanted: number;
  picked: PickedReviewer[];
}

export interface ResolveDependencies extends PickDependencies {
  lookUp: (members: string[]) => Promise<LookUpGroupReply>;
}

export type ResolvedRequest =
  { ok: true; members: string[]; reRequest: string[]; picks: AskPick[] } | { ok: false; error: string };

export const resolveRequest = async (
  selection: Selection,
  reRequest: string[],
  dependencies: ResolveDependencies,
): Promise<ResolvedRequest> => {
  const members = fixedMembers(selection);
  const picks: AskPick[] = [];
  for (const group of selection.groups.filter(asksSome)) {
    const lookup = await dependencies.lookUp(group.members);
    if (!lookup.ok) return { ok: false, error: lookup.error };
    const { wanted, picked } = await pickFromGroup(group, lookup, members, dependencies);
    members.push(...picked.map(({ login }) => login));
    if (wanted > 0) picks.push({ groupName: group.name, wanted, picked });
  }
  return { ok: true, members: uniqueLogins([...members, ...reRequest]), reRequest, picks };
};

const describePicked = ({ login, openRequests }: PickedReviewer) =>
  `${login} (${openRequests === null ? "count unknown" : `${openRequests} open`})`;

const describePick = ({ groupName, wanted, picked }: AskPick): string[] => [
  picked.length > 0
    ? `Picked from ${groupName} by review load: ${picked.map(describePicked).join(", ")}.`
    : "",
  picked.length < wanted ? `Only ${picked.length} of ${wanted} could be picked from ${groupName}.` : "",
];

export interface SendDescription {
  headline: string;
  details: string;
}

const withoutSkippedReviewers = (picks: AskPick[], skipped: readonly ReviewLeft[]): AskPick[] => {
  const skippedLogins = skipped.map((review) => review.login);
  return picks.map((pick) => ({
    ...pick,
    picked: pick.picked.filter(({ login }) => !isTicked(skippedLogins, login)),
  }));
};

export const describeSend = (
  outcome: ReviewRequestOutcome,
  label: string,
  picks: AskPick[],
): SendDescription => {
  const requested =
    outcome.added.length > 0 ? `Requested ${outcome.added.join(", ")}` : "Nobody new to request";
  const skipped = outcome.skippedReviewed.length;
  return {
    headline: `${requested}${label ? ` from ${label}` : ""}${skipped > 0 ? ` · skipped ${skipped} who reviewed` : ""}`,
    details: joinSentences([
      ...withoutSkippedReviewers(picks, outcome.skippedReviewed).flatMap(describePick),
      listSentence("Already requested: ", outcome.alreadyRequested),
      listSentence("Skipped who already reviewed: ", outcome.skippedReviewed.map(describeReviewLeft)),
      describeOutcomeProblems(outcome),
    ]),
  };
};
