import { CloseIcon } from "./icons";
import type { StripMessage } from "./pullRequestMemory";

export function MessageStrip({
  message,
  working,
  removing,
  locked,
  onRemove,
  onDismiss,
}: {
  message: StripMessage | null;
  working: string;
  removing: boolean;
  locked: boolean;
  onRemove: () => void;
  onDismiss: () => void;
}) {
  if (working.length > 0) {
    return (
      <div className="strip strip-running" role="status">
        <span className="strip-text">
          <span className="strip-headline" title={working}>
            {working}
          </span>
        </span>
      </div>
    );
  }
  if (message === null) return null;
  return (
    <div className={`strip strip-${message.tone}`} role="status">
      <span className="strip-text">
        <span className="strip-headline" title={message.headline}>
          {message.headline}
        </span>
        {message.details && (
          <details className="strip-more">
            <summary>Details</summary>
            <small className="strip-details" title={message.details}>
              {message.details}
            </small>
          </details>
        )}
      </span>
      {message.removable.length > 0 && (
        <button type="button" className="strip-action" disabled={locked} onClick={onRemove}>
          {removing ? "Removing…" : "Remove"}
        </button>
      )}
      <button
        type="button"
        className="icon-button strip-dismiss"
        aria-label="Dismiss"
        title="Dismiss"
        onClick={onDismiss}
      >
        <CloseIcon />
      </button>
    </div>
  );
}
