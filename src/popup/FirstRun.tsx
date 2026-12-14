import { useEffect } from "react";
import { isPersonLogin } from "../groups/group";
import type { PullRequestReviews } from "./groupHints";
import type { Ticks } from "./pullRequestMemory";
import { tickLogins } from "./selection";

const requestedHere = (reviews: PullRequestReviews): string[] =>
  reviews.requested.filter((login) => login.includes("/") || isPersonLogin(login));

export const useFirstRunTicks = ({
  active,
  reviews,
  ticksReady,
  ticks,
  changeTicks,
}: {
  active: boolean;
  reviews: PullRequestReviews | null;
  ticksReady: boolean;
  ticks: Ticks;
  changeTicks: (change: (current: Ticks) => Ticks) => void;
}): void => {
  useEffect(() => {
    if (!active || !ticksReady || ticks.seeded || reviews === null) return;
    changeTicks((current) => ({
      ...current,
      people: tickLogins(current.people, requestedHere(reviews)),
      seeded: true,
    }));
  }, [active, reviews, ticksReady, ticks.seeded, changeTicks]);
};

export function FirstRunIntro({
  onPullRequest,
  onNewGroup,
}: {
  onPullRequest: boolean;
  onNewGroup: () => void;
}) {
  return (
    <section className="intro" aria-label="Getting started">
      <p>
        <strong>Save the people you ask often as a group.</strong> Next time it is one click.
      </p>
      {!onPullRequest && (
        <>
          <p className="note">Open a pull request to see everyone you can request, or start a group here.</p>
          <button type="button" className="btn btn-primary" onClick={onNewGroup}>
            New group
          </button>
        </>
      )}
    </section>
  );
}
