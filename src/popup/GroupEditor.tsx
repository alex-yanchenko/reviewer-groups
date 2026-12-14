import { useState } from "react";
import { parseMemberList } from "../groups/memberList";
import type { ReviewerCandidate } from "../messages";
import { AddPeople } from "./AddPeople";
import { ConfirmDelete } from "./ConfirmDelete";
import type { Directory } from "./directory";
import type { GroupEdit } from "./draft";
import { readGroupEdit, type EditedGroup } from "./groupSettings";
import { BackHeader } from "./Header";
import { MemberChips } from "./MemberChips";
import { MoreOptions } from "./MoreOptions";
import { isTicked, tickLogins } from "./selection";

export interface EditorActions {
  onChange: (edit: GroupEdit) => void;
  onSave: (edited: EditedGroup) => void;
  onCancel: () => void;
  onDelete: () => void;
}

function EditorFooter({
  groupName,
  canDelete,
  onCancel,
  onSave,
  onDelete,
}: {
  groupName: string;
  canDelete: boolean;
  onCancel: () => void;
  onSave: () => void;
  onDelete: () => void;
}) {
  const [confirming, setConfirming] = useState(false);
  if (confirming) {
    return (
      <footer
        className="footer"
        onKeyDown={(event) => {
          if (event.key !== "Escape") return;
          event.stopPropagation();
          setConfirming(false);
        }}
      >
        <ConfirmDelete
          groupName={groupName}
          focusCancelOnMount
          onCancel={() => setConfirming(false)}
          onDelete={onDelete}
        />
      </footer>
    );
  }
  return (
    <footer className="footer footer-line">
      {canDelete && (
        <button type="button" className="link-button link-danger" onClick={() => setConfirming(true)}>
          Delete group
        </button>
      )}
      <span className="footer-summary" />
      <button type="button" className="btn" onClick={onCancel}>
        Cancel
      </button>
      <button type="button" className="btn btn-primary" onClick={onSave}>
        Save
      </button>
    </footer>
  );
}

export function GroupEditor({
  edit,
  savedName,
  directory,
  found,
  search,
  repositoryChoices,
  onSearch,
  actions,
}: {
  edit: GroupEdit;
  savedName: string | null;
  directory: Directory;
  found: ReviewerCandidate[];
  search: string;
  repositoryChoices: readonly string[];
  onSearch: (search: string) => void;
  actions: EditorActions;
}) {
  const [asksSome, setAsksSome] = useState(edit.ask !== "");
  const [problem, setProblem] = useState("");
  const change = (changes: Partial<GroupEdit>) => actions.onChange({ ...edit, ...changes });

  const addTyped = () => {
    const { members, invalid } = parseMemberList(search);
    change({ members: tickLogins(edit.members, members) });
    setProblem(invalid.length > 0 ? `Not GitHub logins: ${invalid.join(", ")}` : "");
    onSearch("");
  };

  const chooseAsksSome = (some: boolean) => {
    setAsksSome(some);
    change({ ask: some ? edit.ask || "1" : "" });
  };

  const save = () => {
    const read = readGroupEdit(edit, asksSome);
    if (typeof read === "string") setProblem(read);
    else actions.onSave(read);
  };

  return (
    <div
      className="editor-view"
      onKeyDown={(event) => {
        if (event.key === "Escape" && !event.defaultPrevented) actions.onCancel();
      }}
    >
      <BackHeader title={edit.groupId === null ? "New group" : "Edit group"} onBack={actions.onCancel} />
      <div className="scroll editor">
        <label className="field">
          <span className="field-label">Name</span>
          <input
            type="text"
            value={edit.name}
            placeholder="Payments"
            onChange={(event) => change({ name: event.target.value })}
          />
        </label>
        <MemberChips
          members={edit.members}
          directory={directory}
          onRemove={(logins) =>
            change({ members: edit.members.filter((member) => !isTicked(logins, member)) })
          }
        />
        <AddPeople
          search={search}
          found={found.filter((person) => !isTicked(edit.members, person.login))}
          onSearch={onSearch}
          onAdd={(login) => {
            change({ members: tickLogins(edit.members, [login]) });
            onSearch("");
          }}
          onAddTyped={addTyped}
        />
        <MoreOptions
          asksSome={asksSome}
          ask={edit.ask}
          repos={edit.repos}
          repositoryChoices={repositoryChoices}
          initiallyOpen={edit.ask !== "" || edit.repos !== ""}
          onAsksSome={chooseAsksSome}
          onAsk={(ask) => change({ ask })}
          onRepos={(repos) => change({ repos })}
        />
        {problem && (
          <p className="problem" role="alert">
            {problem}
          </p>
        )}
      </div>
      <EditorFooter
        groupName={savedName ?? edit.name}
        canDelete={savedName !== null}
        onCancel={actions.onCancel}
        onSave={save}
        onDelete={actions.onDelete}
      />
    </div>
  );
}
