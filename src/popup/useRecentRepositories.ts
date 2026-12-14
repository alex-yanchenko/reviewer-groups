import { useEffect, useState } from "react";
import type { RecentRepositoriesStore } from "./recentRepositories";

export const useRecentRepositories = (
  store: RecentRepositoriesStore,
  repository: string | null,
): string[] => {
  const [recent, setRecent] = useState<string[]>([]);
  useEffect(() => {
    let showing = true;
    const kept = repository === null ? store.load() : store.record(repository);
    kept.then(
      (repositories) => {
        if (showing) setRecent(repositories);
      },
      () => undefined,
    );
    return () => {
      showing = false;
    };
  }, [store, repository]);
  return recent;
};
