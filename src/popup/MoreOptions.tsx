import { useId, useState } from "react";
import { RepositoryField } from "./RepositoryField";

const SOME_PICKS = "Some asks that many, picking the members with the fewest open review requests.";

export function MoreOptions({
  asksSome,
  ask,
  repos,
  repositoryChoices,
  initiallyOpen,
  onAsksSome,
  onAsk,
  onRepos,
}: {
  asksSome: boolean;
  ask: string;
  repos: string;
  repositoryChoices: readonly string[];
  initiallyOpen: boolean;
  onAsksSome: (asksSome: boolean) => void;
  onAsk: (ask: string) => void;
  onRepos: (repos: string) => void;
}) {
  const askName = useId();
  const askLabel = useId();
  const [open, setOpen] = useState(initiallyOpen);
  return (
    <details className="more-options" open={open} onToggle={(event) => setOpen(event.currentTarget.open)}>
      <summary>More options</summary>
      <div className="option-row" role="radiogroup" aria-labelledby={askLabel} title={SOME_PICKS}>
        <span className="field-label" id={askLabel}>
          Ask
        </span>
        <label>
          <input type="radio" name={askName} checked={!asksSome} onChange={() => onAsksSome(false)} />
          Everyone
        </label>
        <label>
          <input type="radio" name={askName} checked={asksSome} onChange={() => onAsksSome(true)} />
          Some
        </label>
        <input
          type="number"
          className="ask-count"
          min={1}
          aria-label="How many to ask"
          aria-description={SOME_PICKS}
          value={ask}
          disabled={!asksSome}
          onChange={(event) => onAsk(event.target.value)}
        />
      </div>
      <RepositoryField repos={repos} choices={repositoryChoices} onRepos={onRepos} />
    </details>
  );
}
