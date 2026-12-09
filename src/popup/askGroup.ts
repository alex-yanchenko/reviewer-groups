import type { Group } from "../groups/group";
import type { LookUpGroupReply } from "../messages";
import { isTicked } from "./selection";

export interface PickedReviewer {
  login: string;
  openRequests: number | null;
}

export type GroupLookup = Omit<Extract<LookUpGroupReply, { ok: true }>, "ok">;

export interface PickDependencies {
  count: (login: string) => Promise<number | null>;
  lastAsked: Record<string, number>;
}

export interface GroupPick {
  wanted: number;
  picked: PickedReviewer[];
}

interface RankedCandidate extends PickedReviewer {
  lastAsked: number;
}

const sameLogin = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();

export const asksSome = (group: Group): boolean =>
  group.ask !== undefined && group.ask < group.members.length;

const fewestOpenRequestsFirst = (a: RankedCandidate, b: RankedCandidate): number => {
  if (a.openRequests !== b.openRequests) {
    if (a.openRequests === null) return 1;
    if (b.openRequests === null) return -1;
    return a.openRequests - b.openRequests;
  }
  return a.lastAsked - b.lastAsked;
};

const rankByLoad = async (
  logins: string[],
  { count, lastAsked }: PickDependencies,
): Promise<RankedCandidate[]> => {
  const ranked = await Promise.all(
    logins.map(async (login) => ({
      login,
      openRequests: await count(login),
      lastAsked: lastAsked[login.toLowerCase()] ?? 0,
    })),
  );
  return ranked.sort(fewestOpenRequestsFirst);
};

const sortLookup = ({ members, author }: GroupLookup) => {
  const isAuthor = (member: string) => author !== null && sameLogin(member, author);
  return {
    requested: members.filter(({ candidate }) => candidate?.requested === true).length,
    eligible: members
      .filter(
        ({ member, candidate }) =>
          candidate !== null &&
          !candidate.requested &&
          candidate.available &&
          candidate.reviewState === null &&
          !isAuthor(member),
      )
      .map(({ member }) => member),
  };
};

export const pickFromGroup = async (
  group: Group,
  lookup: GroupLookup,
  taken: readonly string[],
  dependencies: PickDependencies,
): Promise<GroupPick> => {
  const { requested, eligible } = sortLookup(lookup);
  const alreadyGoing = eligible.filter((member) => isTicked(taken, member)).length;
  const asked = Math.min(group.ask ?? group.members.length, group.members.length);
  const wanted = Math.max(0, asked - requested - alreadyGoing);
  if (wanted === 0) return { wanted, picked: [] };
  const candidates = eligible.filter((member) => !isTicked(taken, member));
  const ranked = await rankByLoad(candidates, dependencies);
  return {
    wanted,
    picked: ranked.slice(0, wanted).map(({ login, openRequests }) => ({ login, openRequests })),
  };
};
