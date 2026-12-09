import type { PopupTab } from "./lastTab";

export const panelId = (tab: PopupTab) => `panel-${tab}`;
const tabId = (tab: PopupTab) => `tab-${tab}`;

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
      aria-controls={panelId(tab)}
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
  return (
    <div className="tabs" role="tablist" aria-label="Reviewer Groups">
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

export const tabPanelProps = (tab: PopupTab) => ({
  id: panelId(tab),
  role: "tabpanel",
  "aria-labelledby": tabId(tab),
});
