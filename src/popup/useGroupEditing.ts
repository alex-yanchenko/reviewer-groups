import { withOptions, type Group } from "../groups/group";
import { EMPTY_DRAFT, type Draft, type GroupEdit } from "./draft";
import { editOf, newEdit, type EditedGroup } from "./groupSettings";
import type { Ticks } from "./pullRequestMemory";

export const useGroupEditing = ({
  groups,
  draft,
  updateDraft,
  changeGroups,
  changeTicks,
  newId,
  clearSearch,
  afterDelete,
}: {
  groups: Group[];
  draft: Draft;
  updateDraft: (draft: Draft) => void;
  changeGroups: (change: (current: Group[]) => Group[], deletedIds?: readonly string[]) => void;
  changeTicks: (change: (current: Ticks) => Ticks) => void;
  newId: () => string;
  clearSearch: () => void;
  afterDelete: (group: Group) => void;
}) => {
  const editing = draft.editing;
  const editedId = editing?.groupId ?? null;
  const editedGroup = editedId === null ? undefined : groups.find((group) => group.id === editedId);

  const open = (edit: GroupEdit) => {
    updateDraft({ editing: edit });
    clearSearch();
  };

  const close = () => {
    updateDraft(EMPTY_DRAFT);
    clearSearch();
  };

  const deleteGroup = (group: Group) => {
    changeGroups((current) => current.filter((other) => other.id !== group.id), [group.id]);
    changeTicks((ticks) => ({ ...ticks, groups: ticks.groups.filter((id) => id !== group.id) }));
    afterDelete(group);
    if (editing?.groupId === group.id) close();
  };

  const save = (edited: EditedGroup) => {
    if (editing === null) return;
    const group = withOptions(
      { ...editedGroup, id: editedGroup?.id ?? newId(), name: edited.name, members: edited.members },
      edited.options,
    );
    changeGroups((current) =>
      editedGroup === undefined
        ? [...current, group]
        : current.map((other) => (other.id === group.id ? group : other)),
    );
    if (editing.fromTicks) changeTicks((ticks) => ({ ...ticks, people: [] }));
    close();
  };

  return {
    editing,
    editedGroup,
    startEdit: (group: Group) => open(editOf(group)),
    startNew: (members: string[] = [], fromTicks = false) => open(newEdit(members, fromTicks)),
    close,
    save,
    deleteGroup,
  };
};
