import { useId } from "react";

export function MoreOptions({
  asksSome,
  ask,
  repos,
  initiallyOpen,
  onAsksSome,
  onAsk,
  onRepos,
}: {
  asksSome: boolean;
  ask: string;
  repos: string;
  initiallyOpen: boolean;
  onAsksSome: (asksSome: boolean) => void;
  onAsk: (ask: string) => void;
  onRepos: (repos: string) => void;
}) {
  const askName = useId();
  return (
    <details className="more-options" open={initiallyOpen}>
      <summary>More options</summary>
      <fieldset className="field">
        <legend className="field-label">Ask</legend>
        <div className="segmented">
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
            value={ask}
            disabled={!asksSome}
            onChange={(event) => onAsk(event.target.value)}
          />
        </div>
        <p className="note">Picks members with the fewest open review requests.</p>
      </fieldset>
      <label className="field">
        <span className="field-label">Show first on</span>
        <input
          type="text"
          value={repos}
          placeholder="northwind/storefront, northwind/*"
          onChange={(event) => onRepos(event.target.value)}
        />
      </label>
      <p className="note">Repositories, such as owner/repo or owner/*.</p>
    </details>
  );
}
