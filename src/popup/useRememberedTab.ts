import { useCallback, useEffect, useRef, useState } from "react";
import type { PopupTab, TabStore } from "./lastTab";

export const useRememberedTab = (store: TabStore): [PopupTab, (tab: PopupTab) => void] => {
  const [tab, setTab] = useState<PopupTab>("groups");
  const chosen = useRef(false);

  useEffect(() => {
    store.load().then(
      (saved) => {
        if (!chosen.current) setTab(saved);
      },
      () => undefined,
    );
  }, [store]);

  const choose = useCallback(
    (next: PopupTab) => {
      chosen.current = true;
      setTab(next);
      void store.save(next).catch(() => undefined);
    },
    [store],
  );

  return [tab, choose];
};
