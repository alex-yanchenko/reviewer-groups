import { REVIEW_STATE_WORDS, type ReviewerCandidate, type ReviewState } from "../messages";
import { isGone, rememberedPerson, type Directory } from "./directory";
import { Face } from "./Face";
import { SearchIcon } from "./icons";
import type { CountSnapshot } from "./openRequestCounter";
import type { TabPanel } from "./Tabs";

const loginKey = (login: string) => login.toLowerCase();

const DOT_CLASS: Record<ReviewState, string> = {
  approved: "dot dot-approved",
  changesRequested: "dot dot-changes",
  commented: "dot dot-commented",
};

const personFor = (directory: Directory, login: string): ReviewerCandidate => ({
  login,
  description: "",
  avatarUrl: null,
  team: login.includes("/"),
  ...rememberedPerson(directory, login),
  requested: false,
  available: true,
  reviewState: null,
});

const rowsFor = (found: ReviewerCandidate[], ticked: string[], directory: Directory): ReviewerCandidate[] => {
  const foundKeys = new Set(found.map((candidate) => loginKey(candidate.login)));
  const tickedElsewhere = ticked
    .filter((login) => !foundKeys.has(loginKey(login)))
    .map((login) => personFor(directory, login));
  return [...tickedElsewhere, ...found];
};

function PersonState({
  person,
  gone,
  openRequests,
}: {
  person: ReviewerCandidate;
  gone: boolean;
  openRequests: number | undefined;
}) {
  return (
    <span className="person-side">
      {person.team && <span>team</span>}
      {person.requested && (
        <span className="state">
          <span className="dot dot-requested" aria-hidden="true" />
          requested
        </span>
      )}
      {!person.requested && person.reviewState !== null && (
        <span className="state">
          <span className={DOT_CLASS[person.reviewState]} aria-hidden="true" />
          {REVIEW_STATE_WORDS[person.reviewState]}
        </span>
      )}
      {!person.available && <span className="state-warn">unavailable</span>}
      {gone && <span className="state-warn">not on GitHub</span>}
      {openRequests !== undefined && openRequests > 0 && (
        <span title={`${openRequests} open requests you can see`}>{openRequests} open</span>
      )}
    </span>
  );
}

function PersonRow({
  person,
  ticked,
  gone,
  openRequests,
  onToggle,
}: {
  person: ReviewerCandidate;
  ticked: boolean;
  gone: boolean;
  openRequests: number | undefined;
  onToggle: () => void;
}) {
  return (
    <li className="person" aria-label={person.login}>
      <label className="person-label">
        <input
          type="checkbox"
          aria-label={person.login}
          checked={ticked}
          disabled={!person.available && !ticked}
          onChange={onToggle}
        />
        <Face login={person.login} avatarUrl={person.avatarUrl} size={24} />
        <span className="person-text">
          <span className="person-login">{person.login}</span>
          {person.description && <span className="person-description">{person.description}</span>}
        </span>
        <PersonState person={person} gone={gone} openRequests={openRequests} />
      </label>
    </li>
  );
}

export function PeopleList({
  panel,
  found,
  directory,
  ticked,
  search,
  problem,
  counts,
  onSearch,
  onToggle,
}: {
  panel: TabPanel;
  found: ReviewerCandidate[];
  directory: Directory;
  ticked: string[];
  search: string;
  problem: string;
  counts: CountSnapshot;
  onSearch: (search: string) => void;
  onToggle: (login: string) => void;
}) {
  const tickedKeys = new Set(ticked.map(loginKey));
  return (
    <>
      <div className="search">
        <SearchIcon />
        <input
          type="search"
          aria-label="Search people"
          placeholder="Search everyone who can review"
          value={search}
          onChange={(event) => onSearch(event.target.value)}
        />
      </div>
      {problem && (
        <p className="problem" role="alert">
          {problem}
        </p>
      )}
      <div className="scroll" {...panel}>
        <ul className="people" aria-label="People">
          {rowsFor(found, ticked, directory).map((person) => (
            <PersonRow
              key={loginKey(person.login)}
              person={person}
              ticked={tickedKeys.has(loginKey(person.login))}
              gone={isGone(directory, person.login)}
              openRequests={counts.counts[loginKey(person.login)]}
              onToggle={() => onToggle(person.login)}
            />
          ))}
        </ul>
        {counts.problem && <p className="note">{counts.problem}</p>}
        {found.length === 0 && search.trim().length > 0 && (
          <p className="section-empty">Nobody matches “{search.trim()}”.</p>
        )}
      </div>
    </>
  );
}
