import { useId, useState } from "react";
import { describeReviewLeft, type ReviewLeft } from "../messages";
import { ClampedNames, runsAsSpans } from "./ClampedNames";
import type { NameRun } from "./nameList";
import {
  describeSelection,
  reRequestChoices,
  requestCount,
  type AskRoom,
  type Selection,
  type SelectionPlan,
} from "./requestPlan";

export interface FooterActions {
  onClear: () => void;
  onRequest: (reRequest: string[]) => void;
  onSaveAsGroup: (() => void) | null;
}

const isEmpty = ({ groups, people }: Selection) => groups.length === 0 && people.length === 0;

const summaryOf = (selection: Selection, plan: SelectionPlan): string =>
  selection.groups.length === 0 &&
  plan.fixedNew.length === 0 &&
  plan.reviewed.length === 0 &&
  plan.alreadyRequested.length === selection.people.length
    ? `${selection.people.length} already requested here`
    : describeSelection(selection);

const TWO_SUMMARY_LINES = 50;

const TWO_FOOTER_LINES = 100;

const TWO_BOX_LINES = 90;

const nameRun = (logins: readonly string[], words: Partial<NameRun> = {}): NameRun => ({
  before: "",
  names: logins,
  after: "",
  separator: ", ",
  ...words,
});

const whoIsAskedRuns = (plan: SelectionPlan): NameRun[] => {
  const nobodyNew =
    plan.fixedNew.length === 0 && plan.asks.length === 0 && plan.reRequestedByName.length === 0;
  const listed = [
    nameRun(plan.fixedNew),
    nameRun(plan.reRequestedByName.map(describeReviewLeft), { before: "re-requests " }),
    nameRun(plan.alreadyRequested, { after: " already requested" }),
    nameRun(
      plan.asks.map(({ group, room }) => `+${room} from ${group.name}`),
      { after: ", picked by review load when sent" },
    ),
  ].filter((run) => run.names.length > 0);
  return nobodyNew ? [nameRun([], { before: "Nobody new to add" }), ...listed] : listed;
};

function SelectionSummary({ selection, plan }: { selection: Selection; plan: SelectionPlan }) {
  const groupNames = nameRun(
    selection.groups.map((group) => group.name),
    { separator: " + " },
  );
  return (
    <span className="footer-summary">
      {selection.people.length === 0 ? (
        <ClampedNames runs={[groupNames]} budget={TWO_SUMMARY_LINES} render={runsAsSpans} />
      ) : (
        summaryOf(selection, plan)
      )}
    </span>
  );
}

function WhoIsAsked({ plan }: { plan: SelectionPlan }) {
  return (
    <p className="footer-who">
      <ClampedNames runs={whoIsAskedRuns(plan)} budget={TWO_FOOTER_LINES} render={runsAsSpans} />
    </p>
  );
}

function ReRequestBox({
  label,
  logins,
  checked,
  onChange,
}: {
  label: string;
  logins: string[];
  checked: boolean;
  onChange: (checked: boolean) => void;
}) {
  const id = useId();
  if (logins.length === 0) return null;
  return (
    <div className="footer-box">
      <input
        id={id}
        type="checkbox"
        aria-label={`${label} ${logins.join(", ")}`}
        checked={checked}
        onChange={(event) => onChange(event.target.checked)}
      />
      <span>
        <ClampedNames
          runs={[nameRun(logins, { before: `${label} ` })]}
          budget={TWO_BOX_LINES}
          render={([shown]) => (
            <label htmlFor={id}>
              {label} <b>{shown?.names.join(", ")}</b>
            </label>
          )}
        />
      </span>
    </div>
  );
}

const loginsOf = (reviews: ReviewLeft[]) => reviews.map(({ login }) => login);

const onTopOfRuns = (asks: AskRoom[]): NameRun[] => [
  nameRun(
    asks.map(({ group }) => `the ${group.ask} ${group.name} asks`),
    { before: "Re-requests come on top of ", separator: " and ", after: "." },
  ),
];

const UNTICKED_BOXES = { others: false, approvers: false };

export const reRequestResetKey = (selection: Selection, plan: SelectionPlan): string =>
  JSON.stringify([selection.groups.map((group) => group.id), selection.people, plan.reviewed]);

export function SelectionFooter({
  selection,
  plan,
  idleText,
  firstRun,
  busy,
  locked,
  actions,
}: {
  selection: Selection;
  plan: SelectionPlan;
  idleText: string;
  firstRun: boolean;
  busy: boolean;
  locked: boolean;
  actions: FooterActions;
}) {
  const resetKey = reRequestResetKey(selection, plan);
  const [boxes, setBoxes] = useState({ ...UNTICKED_BOXES, resetKey });
  const { others: reRequestOthers, approvers: reRequestApprovers } =
    boxes.resetKey === resetKey ? boxes : UNTICKED_BOXES;
  const tickBox = (box: keyof typeof UNTICKED_BOXES) => (checked: boolean) =>
    setBoxes({ others: reRequestOthers, approvers: reRequestApprovers, [box]: checked, resetKey });
  const { others, approvers } = reRequestChoices(plan);
  const reRequestedByBox = [
    ...(reRequestOthers ? loginsOf(others) : []),
    ...(reRequestApprovers ? loginsOf(approvers) : []),
  ];
  const reRequest = [...loginsOf(plan.reRequestedByName), ...reRequestedByBox];
  const count = requestCount(plan, reRequestedByBox);
  const nothingToRequest = requestCount(plan, [...loginsOf(others), ...loginsOf(approvers)]) === 0;
  const savingIsTheOnlyAction = firstRun && actions.onSaveAsGroup !== null && nothingToRequest;

  return (
    <footer className="footer" role="region" aria-label="Selection">
      {isEmpty(selection) ? (
        <p className="footer-idle">{idleText}</p>
      ) : (
        <>
          <div className="footer-line">
            <SelectionSummary selection={selection} plan={plan} />
            <button type="button" className="link-button" onClick={actions.onClear}>
              Clear
            </button>
            {actions.onSaveAsGroup !== null && (
              <button
                type="button"
                className={savingIsTheOnlyAction ? "btn btn-primary" : "btn"}
                onClick={actions.onSaveAsGroup}
              >
                Save as group
              </button>
            )}
            {!savingIsTheOnlyAction && (
              <button
                type="button"
                className="btn btn-primary"
                aria-busy={busy}
                disabled={locked || count === 0}
                onClick={() => actions.onRequest(reRequest)}
              >
                {busy ? "Requesting…" : `Request ${count}`}
              </button>
            )}
          </div>
          <WhoIsAsked plan={plan} />
          <ReRequestBox
            label="Also re-request"
            logins={others.map(describeReviewLeft)}
            checked={reRequestOthers}
            onChange={tickBox("others")}
          />
          <ReRequestBox
            label="Also re-request approver"
            logins={loginsOf(approvers)}
            checked={reRequestApprovers}
            onChange={tickBox("approvers")}
          />
          {plan.asks.length > 0 && plan.reviewed.length > 0 && (
            <p className="footer-note">
              <ClampedNames runs={onTopOfRuns(plan.asks)} budget={TWO_FOOTER_LINES} render={runsAsSpans} />
            </p>
          )}
        </>
      )}
    </footer>
  );
}
