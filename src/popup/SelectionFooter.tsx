import { useState } from "react";
import { describeReviewLeft, type ReviewLeft } from "../messages";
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

function WhoIsAsked({ plan }: { plan: SelectionPlan }) {
  const names = plan.fixedNew.join(", ");
  return (
    <p className="footer-who">
      {names.length > 0 && <span>{names}</span>}
      {names.length === 0 && plan.asks.length === 0 && plan.reRequestedByName.length === 0 && (
        <span>Nobody new to add</span>
      )}
      {plan.reRequestedByName.length > 0 && (
        <span> · re-requests {plan.reRequestedByName.map(describeReviewLeft).join(", ")}</span>
      )}
      {plan.alreadyRequested.length > 0 && (
        <span> · {plan.alreadyRequested.join(", ")} already requested</span>
      )}
      {plan.asks.map(({ group, room }) => (
        <span key={group.id} className="footer-ask">
          +{room} from {group.name}, picked by review load when sent
        </span>
      ))}
    </p>
  );
}

function ReRequestBox({
  label,
  names,
  checked,
  onChange,
}: {
  label: string;
  names: string[];
  checked: boolean;
  onChange: (checked: boolean) => void;
}) {
  if (names.length === 0) return null;
  return (
    <label className="footer-box">
      <input type="checkbox" checked={checked} onChange={(event) => onChange(event.target.checked)} />
      <span>
        {label} <b>{names.join(", ")}</b>
      </span>
    </label>
  );
}

const loginsOf = (reviews: ReviewLeft[]) => reviews.map(({ login }) => login);

const onTopOf = (asks: AskRoom[]) =>
  `Re-requests come on top of ${asks.map(({ group }) => `the ${group.ask} ${group.name} asks`).join(" and ")}.`;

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
            <span className="footer-summary">{summaryOf(selection, plan)}</span>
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
            names={others.map(describeReviewLeft)}
            checked={reRequestOthers}
            onChange={tickBox("others")}
          />
          <ReRequestBox
            label="Also re-request approver"
            names={loginsOf(approvers)}
            checked={reRequestApprovers}
            onChange={tickBox("approvers")}
          />
          {plan.asks.length > 0 && plan.reviewed.length > 0 && (
            <p className="footer-note">{onTopOf(plan.asks)}</p>
          )}
        </>
      )}
    </footer>
  );
}
