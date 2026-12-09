import { Fragment, useState, type ReactNode } from "react";
import { clampNameRuns, moreLabel, RUN_SEPARATOR, type NameRun } from "./nameList";

export const runText = ({ before, names, after, separator }: NameRun) =>
  `${before}${names.join(separator)}${after}`;

export const runsAsSpans = (runs: readonly NameRun[]) =>
  runs.map((run, index) => (
    <Fragment key={index}>
      {index > 0 && RUN_SEPARATOR}
      <span>{runText(run)}</span>
    </Fragment>
  ));

export function ClampedNames({
  runs,
  budget,
  render,
}: {
  runs: readonly NameRun[];
  budget: number;
  render: (shown: readonly NameRun[]) => ReactNode;
}) {
  const [expanded, setExpanded] = useState(false);
  const clamped = clampNameRuns(runs, budget);
  return (
    <>
      {render(expanded || clamped.hidden === 0 ? runs : clamped.runs)}
      {clamped.hidden > 0 && (
        <>
          {" "}
          <button
            type="button"
            className="more-names"
            aria-expanded={expanded}
            onClick={() => setExpanded(!expanded)}
          >
            {expanded ? "Show less" : moreLabel(clamped.hidden)}
          </button>
        </>
      )}
    </>
  );
}
