import { useId, type KeyboardEvent } from "react";
import type { ReviewerCandidate } from "../messages";
import { Face } from "./Face";
import { SearchIcon } from "./icons";

export function AddPeople({
  search,
  found,
  onSearch,
  onAdd,
  onAddTyped,
}: {
  search: string;
  found: ReviewerCandidate[];
  onSearch: (search: string) => void;
  onAdd: (login: string) => void;
  onAddTyped: () => void;
}) {
  const listId = useId();
  const open = search.trim().length > 0 && found.length > 0;
  const addTypedOnEnter = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key !== "Enter") return;
    event.preventDefault();
    onAddTyped();
  };

  return (
    <div className="add-people">
      <div className="search">
        <SearchIcon />
        <input
          type="text"
          role="combobox"
          aria-label="Add people"
          aria-expanded={open}
          aria-controls={listId}
          aria-autocomplete="list"
          placeholder="Add people, or type logins and Enter"
          title="Search for people, or type logins separated by commas and press Enter"
          value={search}
          onChange={(event) => onSearch(event.target.value)}
          onKeyDown={addTypedOnEnter}
        />
      </div>
      {open && (
        <ul className="found" role="listbox" id={listId} aria-label="People found">
          {found.map((person) => (
            <li
              key={person.login.toLowerCase()}
              role="option"
              aria-selected={false}
              className="found-person"
              onClick={() => onAdd(person.login)}
            >
              <Face login={person.login} avatarUrl={person.avatarUrl} size={20} />
              <span className="person-login">{person.login}</span>
              {person.description && <span className="person-description">{person.description}</span>}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
