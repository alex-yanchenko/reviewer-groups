import type { Group } from "../groups/group";
import type { ReviewState } from "../messages";
import { FaceStack } from "./Face";
import type { Directory } from "./directory";
import { countLabel, describeHint, hintFor, type GroupHint, type GroupStanding } from "./groupHints";
import { GroupMenu, type GroupMenuActions } from "./GroupMenu";
import { GripIcon, SendIcon } from "./icons";
import { useSortableRow } from "./useSortableRows";

export interface RowState {
  standing: GroupStanding | null;
  goneMembers: number;
  ticked: boolean;
  sending: boolean;
  locked: boolean;
}

export interface RowActions extends GroupMenuActions {
  onToggle: () => void;
  onSend: () => void;
}

const DOT_CLASS: Record<ReviewState, string> = {
  approved: "dot dot-approved",
  changesRequested: "dot dot-changes",
  commented: "dot dot-commented",
};

const hintOf = (standing: GroupStanding | null): GroupHint =>
  standing === null ? { kind: "none" } : hintFor(standing);

function Hint({ hint }: { hint: GroupHint }) {
  if (hint.kind === "none") return null;
  return (
    <span className="hint">
      {hint.kind === "reviewed" && <span className={DOT_CLASS[hint.reviewState]} aria-hidden="true" />}
      {describeHint(hint)}
    </span>
  );
}

function MemberCount({ group, goneMembers }: { group: Group; goneMembers: number }) {
  const { text, title, name } = countLabel(group);
  const gone = goneMembers > 0 ? `, ${goneMembers} no longer on GitHub` : "";
  return (
    <span
      role="img"
      className={goneMembers > 0 ? "count count-gone" : "count"}
      aria-label={`${name}${gone}`}
      title={`${title}${gone}`}
    >
      {text}
    </span>
  );
}

function SendOrOnIt({
  group,
  standing,
  sending,
  locked,
  onSend,
}: {
  group: Group;
  standing: GroupStanding | null;
  sending: boolean;
  locked: boolean;
  onSend: () => void;
}) {
  if (standing?.onIt === true) {
    return (
      <span className="on-it" title="Everyone this group would ask is already on the pull request">
        On it
      </span>
    );
  }
  return (
    <button
      type="button"
      className={sending ? "send send-busy" : "send"}
      aria-label={`Request ${group.name}`}
      aria-busy={sending}
      title={standing === null ? `Request ${group.name}` : `Request ${standing.wouldAsk} from ${group.name}`}
      disabled={locked}
      onClick={onSend}
    >
      <SendIcon />
    </button>
  );
}

export function GroupRow({
  group,
  section,
  directory,
  canRequest,
  state,
  actions,
}: {
  group: Group;
  section: string;
  directory: Directory;
  canRequest: boolean;
  state: RowState;
  actions: RowActions;
}) {
  const { rowRef, handleRef, dragging, dropEdge } = useSortableRow({
    groupId: group.id,
    section,
    enabled: true,
  });
  const tickId = `tick-${section}-${group.id}`;
  const hint = hintOf(state.standing);
  const hintText = describeHint(hint);
  const classes = [
    "row",
    state.ticked ? "row-ticked" : "",
    state.standing?.onIt === true ? "row-done" : "",
    dragging ? "row-dragging" : "",
    dropEdge === "top" ? "drop-before" : dropEdge === "bottom" ? "drop-after" : "",
  ].filter((name) => name.length > 0);

  return (
    <li ref={rowRef} className={classes.join(" ")} aria-label={group.name} data-group-id={group.id}>
      <span ref={handleRef} className="grip" title="Drag to reorder" aria-hidden="true">
        <GripIcon />
      </span>
      {canRequest && (
        <input
          id={tickId}
          type="checkbox"
          className="tick"
          aria-label={hintText === "" ? group.name : `${group.name}, ${hintText}`}
          checked={state.ticked}
          onChange={actions.onToggle}
        />
      )}
      {canRequest ? (
        <label htmlFor={tickId} className="grow">
          <span className="name">{group.name}</span>
          <Hint hint={hint} />
        </label>
      ) : (
        <span className="grow">
          <span className="name">{group.name}</span>
        </span>
      )}
      <FaceStack members={group.members} directory={directory} />
      <MemberCount group={group} goneMembers={state.goneMembers} />
      {canRequest && (
        <SendOrOnIt
          group={group}
          standing={state.standing}
          sending={state.sending}
          locked={state.locked}
          onSend={actions.onSend}
        />
      )}
      <GroupMenu groupName={group.name} actions={actions} />
    </li>
  );
}
