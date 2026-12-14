export const MOST_SHOWN = 6;

const withoutRepeats = (patterns: readonly string[]): string[] => {
  const seen = new Set<string>();
  return patterns.filter((pattern) => {
    const key = pattern.toLowerCase();
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
};

export const repositoryEntries = (text: string): string[] =>
  withoutRepeats(text.split(/[\s,]+/).filter((part) => part.length > 0));

export const repositoryChoices = ({
  repository,
  recent,
  otherGroupPatterns,
}: {
  repository: string | null;
  recent: readonly string[];
  otherGroupPatterns: readonly string[];
}): string[] =>
  withoutRepeats([
    ...(repository === null ? [] : [repository, `${repository.split("/")[0] ?? ""}/*`]),
    ...recent,
    ...otherGroupPatterns,
  ]);

export const suggestionsFor = (
  choices: readonly string[],
  chosen: readonly string[],
  typed: string,
): string[] => {
  const needle = typed.trim().toLowerCase();
  const taken = new Set(chosen.map((pattern) => pattern.toLowerCase()));
  return choices
    .filter((choice) => !taken.has(choice.toLowerCase()) && choice.toLowerCase().includes(needle))
    .slice(0, MOST_SHOWN);
};
