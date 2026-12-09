import type { KeyboardEvent } from "react";
import type { PopupTab } from "./lastTab";

export const panelId = (tab: PopupTab) => `panel-${tab}`;
const tabId = (tab: PopupTab) => `tab-${tab}`;

const TAB_ORDER: readonly PopupTab[] = ["groups", "people"];

const neighbour = (tab: PopupTab, key: string): PopupTab | undefined => {
  const last = TAB_ORDER.length - 1;
  const index = TAB_ORDER.indexOf(tab);
  const target = {
    ArrowRight: index === last ? 0 : index + 1,
    ArrowLeft: index === 0 ? last : index - 1,
    Home: 0,
    End: last,
  }[key];
  return target === undefined ? undefined : TAB_ORDER[target];
};

function TabButton({
  tab,
  label,
  count,
  selected,
  onChoose,
}: {
  tab: PopupTab;
  label: string;
  count?: number;
  selected: boolean;
  onChoose: (tab: PopupTab) => void;
}) {
  return (
    <button
      type="button"
      role="tab"
      id={tabId(tab)}
      aria-label={label}
      aria-selected={selected}
      aria-controls={selected ? panelId(tab) : undefined}
      tabIndex={selected ? 0 : -1}
      className={selected ? "tab tab-selected" : "tab"}
      onClick={() => onChoose(tab)}
    >
      {label}
      {count !== undefined && <span className="tab-count">{count}</span>}
    </button>
  );
}

export function Tabs({
  tab,
  groupCount,
  onChoose,
}: {
  tab: PopupTab;
  groupCount: number;
  onChoose: (tab: PopupTab) => void;
}) {
  const moveWithKeys = (event: KeyboardEvent<HTMLDivElement>) => {
    const target = neighbour(tab, event.key);
    if (target === undefined) return;
    event.preventDefault();
    onChoose(target);
    event.currentTarget.querySelector<HTMLElement>(`#${tabId(target)}`)?.focus();
  };

  return (
    <div className="tabs" role="tablist" aria-label="Reviewer Groups" onKeyDown={moveWithKeys}>
      <TabButton
        tab="groups"
        label="Groups"
        count={groupCount}
        selected={tab === "groups"}
        onChoose={onChoose}
      />
      <TabButton tab="people" label="People" selected={tab === "people"} onChoose={onChoose} />
    </div>
  );
}

export type TabPanel = { id: string; role: "tabpanel"; "aria-labelledby": string } | Record<string, never>;

export const NOT_A_TAB: TabPanel = {};

export const tabPanelProps = (tab: PopupTab): TabPanel => ({
  id: panelId(tab),
  role: "tabpanel",
  "aria-labelledby": tabId(tab),
});
