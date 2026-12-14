import { isGone, rememberedPerson, type Directory } from "./directory";
import { Face } from "./Face";
import { CloseIcon } from "./icons";

export function MemberChips({
  members,
  directory,
  onRemove,
}: {
  members: string[];
  directory: Directory;
  onRemove: (logins: string[]) => void;
}) {
  const gone = members.filter((member) => isGone(directory, member));
  return (
    <>
      <p className="field-label">Members · {members.length}</p>
      <ul className="chips" aria-label="Members">
        {members.map((member) => (
          <li
            key={member.toLowerCase()}
            className={isGone(directory, member) ? "chip chip-gone" : "chip"}
            aria-label={member}
            title={isGone(directory, member) ? "No longer on GitHub" : member}
          >
            <Face login={member} avatarUrl={rememberedPerson(directory, member)?.avatarUrl} size={18} />
            <span className="chip-login">{member}</span>
            <button
              type="button"
              className="chip-remove"
              aria-label={`Remove ${member}`}
              onClick={() => onRemove([member])}
            >
              <CloseIcon />
            </button>
          </li>
        ))}
      </ul>
      {gone.length > 0 && gone.length < members.length && (
        <button type="button" className="link-button chips-gone" onClick={() => onRemove(gone)}>
          Remove {gone.length} no longer on GitHub
        </button>
      )}
    </>
  );
}
