import { useCallback, useEffect, useState } from "react";
import type { PopupTab, TabStore } from "./lastTab";

const FALLBACK_TAB: PopupTab = "groups";

const LOAD_TIMEOUT_MS = 300;

export const useRememberedTab = (store: TabStore): [PopupTab | null, (tab: PopupTab) => void] => {
  const [tab, setTab] = useState<PopupTab | null>(null);

  useEffect(() => {
    const fallBack = () => setTab((current) => current ?? FALLBACK_TAB);
    const timer = setTimeout(fallBack, LOAD_TIMEOUT_MS);
    store.load().then((saved) => setTab((current) => current ?? saved), fallBack);
    return () => clearTimeout(timer);
  }, [store]);

  const choose = useCallback(
    (next: PopupTab) => {
      setTab(next);
      void store.save(next).catch(() => undefined);
    },
    [store],
  );

  return [tab, choose];
};
