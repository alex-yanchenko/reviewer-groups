export interface NameRun {
  before: string;
  names: readonly string[];
  after: string;
  separator: string;
}

export interface ClampedNameRuns {
  runs: NameRun[];
  hidden: number;
}

export const RUN_SEPARATOR = " · ";

export const moreLabel = (hidden: number) => `+${hidden} more`;

const namesFitting = (names: readonly string[], separator: string, room: number): string[] => {
  const fitting: string[] = [];
  let used = 0;
  for (const name of names) {
    const next = used + (fitting.length > 0 ? separator.length : 0) + name.length;
    if (next > room) break;
    fitting.push(name);
    used = next;
  }
  return fitting;
};

const lengthOf = ({ before, names, after, separator }: NameRun) =>
  before.length + names.join(separator).length + after.length;

const clampWithin = (runs: readonly NameRun[], budget: number): ClampedNameRuns => {
  const kept: NameRun[] = [];
  let used = 0;
  let hidden = 0;
  let cut = false;
  for (const run of runs) {
    if (cut) {
      hidden += run.names.length;
      continue;
    }
    const joining = kept.length > 0 ? RUN_SEPARATOR.length : 0;
    const room = budget - used - joining - run.before.length - run.after.length;
    const fitting = namesFitting(run.names, run.separator, room);
    const firstNameAnyway = kept.length === 0 && fitting.length === 0;
    const names = firstNameAnyway ? run.names.slice(0, 1) : fitting;
    hidden += run.names.length - names.length;
    cut = names.length < run.names.length;
    if (names.length === 0 && (run.names.length > 0 || room < 0)) {
      cut = true;
      continue;
    }
    const shown = { ...run, names };
    kept.push(shown);
    used += joining + lengthOf(shown);
  }
  return { runs: kept, hidden };
};

export const clampNameRuns = (runs: readonly NameRun[], budget: number): ClampedNameRuns => {
  const whole = clampWithin(runs, budget);
  if (whole.hidden === 0) return whole;
  const everyName = runs.reduce((count, run) => count + run.names.length, 0);
  return clampWithin(runs, budget - moreLabel(everyName).length - 1);
};
