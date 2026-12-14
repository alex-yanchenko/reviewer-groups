import { useEffect, useId, useRef, useState, type KeyboardEvent } from "react";
import { repoPatternSchema } from "../groups/repoPatterns";
import { CloseIcon } from "./icons";
import { repositoryEntries, suggestionsFor } from "./repositoryChoices";

const REPOSITORY_FORMS = "Repositories, such as owner/repo or owner/*. Press Enter to add one.";

const NOT_A_PATTERN = "Not an owner/repo or owner/* pattern.";

const sameEntry = (one: string, other: string) => one.toLowerCase() === other.toLowerCase();

const joinEntries = (entries: readonly string[]): string => entries.join(", ");

export function RepositoryField({
  repos,
  choices,
  onRepos,
}: {
  repos: string;
  choices: readonly string[];
  onRepos: (repos: string) => void;
}) {
  const inputId = useId();
  const listId = useId();
  const [typed, setTyped] = useState("");
  const [focused, setFocused] = useState(false);
  const [dismissed, setDismissed] = useState(false);
  const [highlight, setHighlight] = useState(-1);
  const [problem, setProblem] = useState("");
  const entries = repositoryEntries(repos);
  const shown = suggestionsFor(choices, entries, typed);
  const open = focused && !dismissed && shown.length > 0;
  const active = open && highlight < shown.length ? highlight : -1;
  const optionId = (index: number) => `${listId}-${index}`;
  const list = useRef<HTMLUListElement>(null);

  useEffect(() => {
    if (open) list.current?.scrollIntoView?.({ block: "nearest" });
  }, [open]);

  const type = (text: string) => {
    setTyped(text);
    setFocused(true);
    setDismissed(false);
    setHighlight(-1);
    setProblem("");
  };

  const add = (pattern: string) => {
    if (!entries.some((entry) => sameEntry(entry, pattern))) onRepos(joinEntries([...entries, pattern]));
    type("");
  };

  const remove = (pattern: string) => {
    onRepos(joinEntries(entries.filter((entry) => !sameEntry(entry, pattern))));
    setHighlight(-1);
  };

  const keepWhatWasTyped = () => {
    setFocused(false);
    const pattern = typed.trim();
    if (pattern.length > 0 && !entries.some((entry) => sameEntry(entry, pattern))) {
      onRepos(joinEntries([...entries, pattern]));
      setTyped("");
      setProblem("");
    }
  };

  const addTyped = () => {
    const pattern = typed.trim();
    if (pattern.length === 0) return;
    if (repoPatternSchema.safeParse(pattern).success) add(pattern);
    else setProblem(NOT_A_PATTERN);
  };

  const moveHighlight = (step: 1 | -1) => {
    if (shown.length === 0) return;
    setDismissed(false);
    setHighlight(
      active === -1 ? (step === 1 ? 0 : shown.length - 1) : (active + step + shown.length) % shown.length,
    );
  };

  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === "Enter") {
      event.preventDefault();
      const suggestion = shown[active];
      if (suggestion === undefined) addTyped();
      else add(suggestion);
    } else if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      moveHighlight(event.key === "ArrowDown" ? 1 : -1);
    } else if (event.key === "Escape" && open) {
      event.preventDefault();
      setDismissed(true);
      setHighlight(-1);
    } else if (event.key === "Backspace" && typed === "") {
      const last = entries.at(-1);
      if (last !== undefined) remove(last);
    }
  };

  return (
    <div className="option-field" title={REPOSITORY_FORMS}>
      <label className="field-label" htmlFor={inputId}>
        Show first on
      </label>
      {entries.length > 0 && (
        <ul className="chips chips-patterns" aria-label="Repositories">
          {entries.map((entry) => (
            <li key={entry.toLowerCase()} className="chip chip-pattern" aria-label={entry}>
              <span className="chip-login">{entry}</span>
              <button
                type="button"
                className="chip-remove"
                aria-label={`Remove ${entry}`}
                onClick={() => remove(entry)}
              >
                <CloseIcon />
              </button>
            </li>
          ))}
        </ul>
      )}
      <input
        id={inputId}
        type="text"
        role="combobox"
        aria-expanded={open}
        aria-controls={listId}
        aria-autocomplete="list"
        aria-activedescendant={active === -1 ? undefined : optionId(active)}
        aria-description={REPOSITORY_FORMS}
        autoComplete="off"
        value={typed}
        placeholder="owner/repo, owner/*"
        onChange={(event) => type(event.target.value)}
        onFocus={() => {
          setFocused(true);
          setDismissed(false);
        }}
        onBlur={keepWhatWasTyped}
        onKeyDown={onKeyDown}
      />
      {problem && <p className="hint">{problem}</p>}
      {open && (
        <ul
          ref={list}
          className="found found-patterns"
          role="listbox"
          id={listId}
          aria-label="Repository suggestions"
        >
          {shown.map((suggestion, index) => (
            <li
              key={suggestion.toLowerCase()}
              id={optionId(index)}
              role="option"
              aria-selected={index === active}
              className={index === active ? "found-person found-active" : "found-person"}
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => add(suggestion)}
            >
              {suggestion}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
