import { useLayoutEffect, useRef } from "react";
import type { Group } from "../groups/group";
import { orderLinkedGroups } from "../groups/repoOrder";
import { linksToRepository } from "../groups/repoPatterns";
import type { Directory } from "./directory";
import { GroupSection, type GroupRowHandlers } from "./GroupSection";
import { SearchIcon } from "./icons";
import { RepositoryListEditor } from "./RepositoryListEditor";
import type { TabPanel } from "./Tabs";
import type { GroupsView } from "./useGroupsView";
import { useAutoScroll } from "./useSortableRows";

export interface GroupsTabProps {
  panel: TabPanel;
  groups: Group[];
  repository: string | null;
  repoOrderIds: string[];
  directory: Directory;
  canRequest: boolean;
  handlers: GroupRowHandlers;
  onReorderGroups: (ids: string[]) => void;
  onReorderRepository: (ids: string[]) => void;
  onNewGroup: () => void;
  onLinkRepository: (group: Group, linked: boolean) => void;
  view: GroupsView;
}

const matchesFilter = (filter: string) => (group: Group) =>
  group.name.toLowerCase().includes(filter.trim().toLowerCase());

const ids = (groups: Group[]) => groups.map((group) => group.id);

function GroupFilter({ filter, onFilter }: { filter: string; onFilter: (filter: string) => void }) {
  return (
    <div className="search">
      <SearchIcon />
      <input
        type="search"
        aria-label="Filter groups"
        placeholder="Filter groups"
        value={filter}
        onChange={(event) => onFilter(event.target.value)}
      />
    </div>
  );
}

function RepositorySections({
  props,
  repository,
  filter,
  onEditList,
}: {
  props: GroupsTabProps;
  repository: string;
  filter: string;
  onEditList: () => void;
}) {
  const { groups, repoOrderIds, directory, canRequest, handlers } = props;
  const isLinked = (group: Group) => linksToRepository(group.repos, repository);
  const linked = orderLinkedGroups(groups.filter(isLinked), repoOrderIds);
  const rest = groups.filter((group) => !isLinked(group));
  return (
    <>
      <GroupSection
        title="This repository"
        link={{ label: "Edit list", onClick: onEditList }}
        section="repository"
        order={ids(linked)}
        shown={linked.filter(matchesFilter(filter))}
        emptyText={linked.length === 0 ? "No groups show first here yet." : "No group matches."}
        directory={directory}
        canRequest={canRequest}
        handlers={handlers}
        onReorder={props.onReorderRepository}
      />
      <GroupSection
        title="All groups"
        link={{ label: "New group", onClick: props.onNewGroup }}
        section="all"
        order={ids(groups)}
        shown={rest.filter(matchesFilter(filter))}
        emptyText={rest.length === 0 ? "Every group shows first here." : "No group matches."}
        directory={directory}
        canRequest={canRequest}
        handlers={handlers}
        onReorder={props.onReorderGroups}
      />
    </>
  );
}

export function GroupsTab(props: GroupsTabProps) {
  const scrollArea = useRef<HTMLDivElement>(null);
  useAutoScroll(scrollArea);
  const { groups, repository, view } = props;
  const { filter, setFilter, editingList, setEditingList } = view;
  const { scroll } = view;
  useLayoutEffect(() => {
    if (scrollArea.current !== null) scrollArea.current.scrollTop = scroll.recall();
  }, [scroll]);

  return (
    <>
      <GroupFilter filter={filter} onFilter={setFilter} />
      <div
        className="scroll"
        {...props.panel}
        ref={scrollArea}
        onScroll={(event) => scroll.remember(event.currentTarget.scrollTop)}
      >
        {repository !== null && editingList ? (
          <RepositoryListEditor
            groups={groups.filter(matchesFilter(filter))}
            repository={repository}
            onToggle={props.onLinkRepository}
            onDone={() => setEditingList(false)}
          />
        ) : repository !== null ? (
          <RepositorySections
            props={props}
            repository={repository}
            filter={filter}
            onEditList={() => setEditingList(true)}
          />
        ) : (
          <GroupSection
            title="Groups"
            link={{ label: "New group", onClick: props.onNewGroup }}
            section="all"
            order={ids(groups)}
            shown={groups.filter(matchesFilter(filter))}
            emptyText="No group matches."
            directory={props.directory}
            canRequest={props.canRequest}
            handlers={props.handlers}
            onReorder={props.onReorderGroups}
          />
        )}
      </div>
    </>
  );
}
