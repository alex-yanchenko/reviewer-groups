import { useId } from "react";
import { withOptions, type Group } from "../groups/group";
import { linksToRepository } from "../groups/repoPatterns";

const isExactly = (pattern: string, repository: string) => pattern.toLowerCase() === repository.toLowerCase();

export const linkedExactly = (group: Group, repository: string): boolean =>
  (group.repos ?? []).some((pattern) => isExactly(pattern, repository));

export const withRepositoryLink = (group: Group, repository: string, linked: boolean): Group => {
  const others = (group.repos ?? []).filter((pattern) => !isExactly(pattern, repository));
  const repos = linked ? [...others, repository] : others;
  return withOptions(group, {
    ...(group.ask === undefined ? {} : { ask: group.ask }),
    ...(repos.length > 0 ? { repos } : {}),
  });
};

const wildcardLinking = (group: Group, repository: string): string | undefined =>
  linkedExactly(group, repository)
    ? undefined
    : (group.repos ?? []).find((pattern) => linksToRepository([pattern], repository));

function RepositoryLink({
  group,
  repository,
  onToggle,
}: {
  group: Group;
  repository: string;
  onToggle: (linked: boolean) => void;
}) {
  const wildcard = wildcardLinking(group, repository);
  const linked = wildcard !== undefined || linkedExactly(group, repository);
  return (
    <li className={wildcard === undefined ? "link-row" : "link-row link-row-covered"}>
      <label className="link-label">
        <input
          type="checkbox"
          aria-label={`Show ${group.name} on ${repository}`}
          checked={linked}
          disabled={wildcard !== undefined}
          onChange={(event) => onToggle(event.target.checked)}
        />
        <span className="name">{group.name}</span>
      </label>
      {wildcard !== undefined && <span className="hint">linked by {wildcard}, change it in Edit</span>}
    </li>
  );
}

export function RepositoryListEditor({
  groups,
  repository,
  onToggle,
  onDone,
}: {
  groups: Group[];
  repository: string;
  onToggle: (group: Group, linked: boolean) => void;
  onDone: () => void;
}) {
  const headingId = useId();
  return (
    <section className="section" aria-labelledby={headingId}>
      <div className="section-head">
        <h2 id={headingId}>This repository</h2>
        <button type="button" className="link-button" onClick={onDone}>
          Done
        </button>
      </div>
      <p className="section-note">Tick the groups to show first on {repository}.</p>
      <ul className="rows">
        {groups.map((group) => (
          <RepositoryLink
            key={group.id}
            group={group}
            repository={repository}
            onToggle={(linked) => onToggle(group, linked)}
          />
        ))}
      </ul>
    </section>
  );
}
