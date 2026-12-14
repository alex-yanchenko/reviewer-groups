import { askSchema, type Group, type GroupOptions } from "../groups/group";
import { parseRepoPatterns } from "../groups/repoPatterns";
import type { GroupEdit } from "./draft";

const WHOLE_NUMBER = /^\d+$/;

const ASK_PROBLEM = "Ask a whole number of people, 1 or more, or choose Everyone.";

export const editOf = (group: Group): GroupEdit => ({
  groupId: group.id,
  name: group.name,
  members: [...group.members],
  ask: group.ask === undefined ? "" : String(group.ask),
  repos: (group.repos ?? []).join(", "),
  fromTicks: false,
});

export const newEdit = (members: string[] = [], fromTicks = false): GroupEdit => ({
  groupId: null,
  name: "",
  members,
  ask: "",
  repos: "",
  fromTicks,
});

const readAsk = (text: string, asksSome: boolean): GroupOptions | string => {
  if (!asksSome) return {};
  const trimmed = text.trim();
  const ask = askSchema.safeParse(WHOLE_NUMBER.test(trimmed) ? Number(trimmed) : Number.NaN);
  return ask.success ? { ask: ask.data } : ASK_PROBLEM;
};

export interface EditedGroup {
  name: string;
  members: string[];
  options: GroupOptions;
}

export const readGroupEdit = (edit: GroupEdit, asksSome: boolean): EditedGroup | string => {
  const name = edit.name.trim();
  if (name.length === 0) return "Give the group a name.";
  if (edit.members.length === 0) return "Add at least one GitHub login.";
  const { patterns, invalid } = parseRepoPatterns(edit.repos);
  if (invalid.length > 0) return `Not owner/repo or owner/* patterns: ${invalid.join(", ")}`;
  const ask = readAsk(edit.ask, asksSome);
  if (typeof ask === "string") return ask;
  return {
    name,
    members: edit.members,
    options: { ...(patterns.length > 0 ? { repos: patterns } : {}), ...ask },
  };
};
