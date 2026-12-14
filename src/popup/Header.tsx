import { BackIcon, GearIcon } from "./icons";

const shortPullRequest = (pullRequest: string): string => pullRequest.split("/").slice(1).join("/");

export function Header({
  pullRequest,
  updating,
  onSettings,
}: {
  pullRequest: string | null;
  updating: boolean;
  onSettings: () => void;
}) {
  return (
    <header className="header">
      <h1 className="header-title">Reviewer Groups</h1>
      {pullRequest !== null && (
        <span className="pr-chip" title={pullRequest}>
          {shortPullRequest(pullRequest)}
        </span>
      )}
      {updating && (
        <span className="updating" aria-live="polite">
          Updating…
        </span>
      )}
      <button
        type="button"
        className="icon-button"
        aria-label="Export or import groups"
        title="Settings: export and import"
        onClick={onSettings}
      >
        <GearIcon />
      </button>
    </header>
  );
}

export function BackHeader({ title, onBack }: { title: string; onBack: () => void }) {
  return (
    <header className="header">
      <button type="button" className="icon-button" aria-label="Back" title="Back" onClick={onBack}>
        <BackIcon />
      </button>
      <h1 className="header-title">{title}</h1>
    </header>
  );
}
