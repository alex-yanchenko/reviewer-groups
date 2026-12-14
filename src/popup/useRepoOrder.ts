import PQueue from "p-queue";
import { useCallback, useEffect, useState } from "react";
import { messageOf } from "./useSavedState";

export interface RepoOrderStore {
  load(repository: string): Promise<string[]>;
  save(repository: string, ids: string[]): Promise<void>;
  watch(onChange: () => void): () => void;
}

export const useRepoOrder = (store: RepoOrderStore, repository: string | null) => {
  const [ids, setIds] = useState<string[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [problem, setProblem] = useState("");
  const [saves] = useState(() => new PQueue({ concurrency: 1 }));

  useEffect(() => {
    if (repository === null) return undefined;
    let showing = true;
    const reload = () =>
      void store.load(repository).then(
        (stored) => {
          if (!showing || saves.size > 0 || saves.pending > 0) return;
          setIds(stored);
          setLoaded(true);
        },
        (error: unknown) => setProblem(`The order for ${repository} could not be read: ${messageOf(error)}`),
      );
    reload();
    const stopWatching = store.watch(reload);
    return () => {
      showing = false;
      stopWatching();
    };
  }, [store, repository, saves]);

  const saveOrder = useCallback(
    (next: string[]) => {
      if (repository === null || !loaded) return;
      setIds(next);
      setProblem("");
      void saves
        .add(() => store.save(repository, next))
        .catch((error: unknown) =>
          setProblem(`The order for ${repository} could not be saved: ${messageOf(error)}`),
        );
    },
    [store, repository, saves, loaded],
  );

  const forget = (forgotten: string[]) => {
    const remaining = ids.filter((id) => !forgotten.includes(id));
    if (remaining.length < ids.length) saveOrder(remaining);
  };

  const clearProblem = useCallback(() => setProblem(""), []);

  return { ids, saveOrder, forget, problem, clearProblem };
};
