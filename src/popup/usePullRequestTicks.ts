import { useCallback, useEffect, useRef, useState } from "react";
import { NO_TICKS, type PullRequestMemory, type Ticks } from "./pullRequestMemory";

export const usePullRequestTicks = (memory: PullRequestMemory, pullRequest: string | null) => {
  const [ticks, setTicks] = useState<Ticks>(NO_TICKS);
  const [ready, setReady] = useState(pullRequest === null);
  const ticksRef = useRef<Ticks>(NO_TICKS);
  const changed = useRef(false);

  useEffect(() => {
    if (pullRequest === null) return;
    void memory
      .loadTicks(pullRequest)
      .then(
        (stored) => {
          if (changed.current) return;
          ticksRef.current = stored;
          setTicks(stored);
        },
        () => undefined,
      )
      .finally(() => setReady(true));
  }, [memory, pullRequest]);

  const changeTicks = useCallback(
    (change: (current: Ticks) => Ticks) => {
      changed.current = true;
      const next = change(ticksRef.current);
      ticksRef.current = next;
      setTicks(next);
      if (pullRequest !== null) void memory.saveTicks(pullRequest, next).catch(() => undefined);
    },
    [memory, pullRequest],
  );

  return { ticks, ticksReady: ready, changeTicks };
};
