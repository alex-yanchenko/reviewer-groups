import { useCallback, useEffect, useState } from "react";
import type { PopupTab, TabStore } from "./lastTab";

const FALLBACK_TAB: PopupTab = "groups";

export const useRememberedTab = (store: TabStore): [PopupTab | null, (tab: PopupTab) => void] => {
  const [tab, setTab] = useState<PopupTab | null>(null);

  useEffect(() => {
    store.load().then(
      (saved) => setTab((current) => current ?? saved),
      () => setTab((current) => current ?? FALLBACK_TAB),
    );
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
