import { useCallback, useState } from "react";
import type { Group } from "../groups/group";
import { linksToRepository, repositoryOf } from "../groups/repoPatterns";
import type {
  ListReviewersReply,
  LookUpGroupReply,
  RemoveReviewersReply,
  RequestReviewReply,
  ReviewerCandidate,
} from "../messages";
import { isGone, markGone, rememberedPeople, rememberPeople, type Directory } from "./directory";
import type { Draft } from "./draft";
import { FirstRunIntro, useFirstRunTicks } from "./FirstRun";
import { GroupEditor } from "./GroupEditor";
import { NO_REVIEWS, standingOf, type PullRequestReviews } from "./groupHints";
import type { GroupRowHandlers } from "./GroupSection";
import { GroupsTab } from "./GroupsTab";
import { Header } from "./Header";
import type { TabStore } from "./lastTab";
import { MessageStrip } from "./MessageStrip";
import type { OpenRequestCounter } from "./openRequestCounter";
import { PeopleList } from "./PeopleTab";
import type { PullRequestMemory, Ticks } from "./pullRequestMemory";
import type { RecentRepositoriesStore } from "./recentRepositories";
import { repositoryChoices } from "./repositoryChoices";
import { withRepositoryLink } from "./RepositoryListEditor";
import { describeSelection, planSelection, type Selection } from "./requestPlan";
import type { RotationStore } from "./rotation";
import { rankSearchResults } from "./searchResults";
import { isTicked, toggleLogin } from "./selection";
import { SelectionFooter } from "./SelectionFooter";
import { NOT_A_TAB, tabPanelProps, Tabs, type TabPanel } from "./Tabs";
import { useGroupEditing } from "./useGroupEditing";
import { useGroupsView } from "./useGroupsView";
import { useOpenRequestCounts } from "./useOpenRequestCounts";
import { usePullRequestTicks } from "./usePullRequestTicks";
import { useRememberedTab } from "./useRememberedTab";
import { useRepoOrder, type RepoOrderStore } from "./useRepoOrder";
import { REMOVE_BUSY, useRequests } from "./useRequests";
import { useRecentRepositories } from "./useRecentRepositories";
import { REFRESH_FAILED_NOTE, useReviewerList, type Reviewers } from "./useReviewerList";
import {
  useSavedState,
  type DirectoryStore,
  type DraftStore,
  type GroupStore,
  type WatchedGroupStore,
} from "./useSavedState";

export type { DirectoryStore, Draft, DraftStore, GroupStore, WatchedGroupStore };

export interface AppProps {
  store: WatchedGroupStore;
  drafts: DraftStore;
  directory: DirectoryStore;
  repoOrders: RepoOrderStore;
  memory: PullRequestMemory;
  lastTab: TabStore;
  recentRepositories: RecentRepositoriesStore;
  requestReview: (members: string[], reRequest: string[]) => Promise<RequestReviewReply>;
  listReviewers: (query: string) => Promise<ListReviewersReply>;
  openRequests: OpenRequestCounter;
  lookUpGroup: (members: string[]) => Promise<LookUpGroupReply>;
  rotation: RotationStore;
  openOptions: () => void;
  removeReviewers: (members: string[]) => Promise<RemoveReviewersReply>;
  newId: () => string;
  pullRequest: string | null;
}

const SELECTION_BUSY = "selection";

const NO_TICKED: Pick<Ticks, "groups" | "people"> = { groups: [], people: [] };

const matchesSearch = (search: string) => (person: ReviewerCandidate) => {
  const needle = search.trim().toLowerCase();
  return person.login.toLowerCase().includes(needle) || person.description.toLowerCase().includes(needle);
};

const peopleFound = (
  reviewers: Reviewers,
  directory: Directory,
  search: string,
  pullRequest: string | null,
): ReviewerCandidate[] => {
  if (reviewers.state === "ready") return rankSearchResults(search, reviewers.candidates);
  if (pullRequest !== null || search.trim() === "") return [];
  return rankSearchResults(search, rememberedPeople(directory).filter(matchesSearch(search)));
};

const inOrderOf = (ids: string[]) => (groups: Group[]) => {
  const rank = (group: Group) => (ids.includes(group.id) ? ids.indexOf(group.id) : ids.length);
  return [...groups].sort((a, b) => rank(a) - rank(b));
};

const editorSuggestions = (
  reviewers: Reviewers,
  found: ReviewerCandidate[],
  search: string,
  pullRequest: string | null,
) =>
  search.trim() === "" ||
  (pullRequest !== null && (reviewers.state !== "ready" || reviewers.query !== search.trim()))
    ? []
    : found;

const idleText = (firstRun: boolean, showingGroups: boolean) => {
  if (firstRun) return "Tick the people you ask often, then save them as a group";
  return showingGroups ? "Tick groups to request several at once" : "Tick people to request them";
};

const toggleId = (ids: string[], id: string) =>
  ids.includes(id) ? ids.filter((other) => other !== id) : [...ids, id];

const rowHandlers = ({
  reviews,
  directory,
  ticked,
  busyKey,
  onToggle,
  onSend,
  onEdit,
  onDelete,
}: {
  reviews: PullRequestReviews | null;
  directory: Directory;
  ticked: string[];
  busyKey: string | null;
  onToggle: (group: Group) => void;
  onSend: (group: Group) => void;
  onEdit: (group: Group) => void;
  onDelete: (group: Group) => void;
}): GroupRowHandlers => ({
  stateOf: (group) => ({
    standing: reviews === null ? null : standingOf(group, reviews),
    goneMembers: group.members.filter((member) => isGone(directory, member)).length,
    ticked: ticked.includes(group.id),
    sending: busyKey === group.id,
    locked: busyKey !== null,
  }),
  actionsOf: (group) => ({
    onToggle: () => onToggle(group),
    onSend: () => onSend(group),
    onEdit: () => onEdit(group),
    onDelete: () => onDelete(group),
  }),
});

export function App(props: AppProps) {
  const { pullRequest, openRequests } = props;
  const saved = useSavedState({ store: props.store, drafts: props.drafts, directoryStore: props.directory });
  const [search, setSearch] = useState("");
  const [rememberedTab, chooseTab] = useRememberedTab(props.lastTab);
  const groupsView = useGroupsView();
  const repository = repositoryOf(pullRequest);
  const repoOrder = useRepoOrder(props.repoOrders, repository);
  const recentRepositories = useRecentRepositories(props.recentRepositories, repository);
  const { updateDirectory } = saved;
  const rememberFound = useCallback(
    (found: ReviewerCandidate[]) => updateDirectory((current) => rememberPeople(current, found)),
    [updateDirectory],
  );
  const { reviewers, reviews, refresh, readAgain } = useReviewerList({
    listReviewers: props.listReviewers,
    pullRequest,
    search,
    ready: saved.directoryReady,
    onFound: rememberFound,
  });
  const { ticks, ticksReady, changeTicks } = usePullRequestTicks(props.memory, pullRequest);
  const requests = useRequests({
    ...props,
    onGone: (gone) => updateDirectory((current) => markGone(current, gone)),
    onWritten: readAgain,
  });
  const groups = saved.groups ?? [];
  const editor = useGroupEditing({
    groups,
    draft: saved.draft,
    updateDraft: saved.updateDraft,
    changeGroups: saved.changeGroups,
    changeTicks,
    newId: props.newId,
    clearSearch: () => setSearch(""),
    afterDelete: (group) => repoOrder.forget([group.id]),
  });
  const firstRun = saved.groups !== null && groups.length === 0 && saved.unreadable === 0;
  useFirstRunTicks({ active: firstRun && pullRequest !== null, reviews, ticksReady, ticks, changeTicks });
  const peopleShown =
    pullRequest !== null && (rememberedTab === "people" || firstRun) && editor.editing === null;
  const counts = useOpenRequestCounts(openRequests, reviewers, peopleShown);

  if (saved.loadProblem) {
    return (
      <main className="popup">
        <p className="problem" role="alert">
          {saved.loadProblem}
        </p>
      </main>
    );
  }
  if (saved.groups === null) return <main className="popup" aria-busy="true" />;

  const notice = saved.notice || repoOrder.problem;
  const showingNotice = notice !== "" && requests.message === null;
  const strip = (
    <MessageStrip
      message={
        showingNotice ? { headline: notice, details: "", tone: "problem", removable: [] } : requests.message
      }
      working={
        requests.busy !== null && requests.busy.key !== REMOVE_BUSY
          ? `Requesting from ${requests.busy.label}…`
          : ""
      }
      removing={requests.busy?.key === REMOVE_BUSY}
      locked={requests.busy !== null}
      onRemove={() => void requests.remove()}
      onDismiss={
        showingNotice
          ? () => {
              saved.clearNotice();
              repoOrder.clearProblem();
            }
          : requests.dismiss
      }
    />
  );

  const found = peopleFound(reviewers, saved.directory, search, pullRequest);

  if (editor.editing !== null) {
    return (
      <main className="popup">
        <GroupEditor
          key={editor.editing.groupId ?? "new"}
          edit={editor.editing}
          savedName={editor.editedGroup?.name ?? null}
          directory={saved.directory}
          found={editorSuggestions(reviewers, found, search, pullRequest)}
          search={search}
          repositoryChoices={repositoryChoices({
            repository,
            recent: recentRepositories,
            otherGroupPatterns: groups
              .filter((group) => group.id !== editor.editing?.groupId)
              .flatMap((group) => group.repos ?? []),
          })}
          onSearch={setSearch}
          actions={{
            onChange: (editing) => saved.updateDraft({ editing }),
            onSave: editor.save,
            onCancel: editor.close,
            onDelete: () => editor.editedGroup !== undefined && editor.deleteGroup(editor.editedGroup),
          }}
        />
        {strip}
      </main>
    );
  }

  const header = (
    <Header pullRequest={pullRequest} updating={refresh === "updating"} onSettings={props.openOptions} />
  );
  const handlers = rowHandlers({
    reviews,
    directory: saved.directory,
    ticked: ticks.groups,
    busyKey: requests.busy?.key ?? null,
    onToggle: (group) =>
      changeTicks((current) => ({ ...current, groups: toggleId(current.groups, group.id) })),
    onSend: (group) => void requests.send(group.id, { groups: [group], people: [] }, [], group.name),
    onEdit: editor.startEdit,
    onDelete: editor.deleteGroup,
  });
  const groupsTab = (panel: TabPanel) => (
    <GroupsTab
      panel={panel}
      groups={groups}
      repository={repository}
      repoOrderIds={repoOrder.ids}
      directory={saved.directory}
      canRequest={pullRequest !== null}
      handlers={handlers}
      onReorderGroups={(ids) => saved.changeGroups(inOrderOf(ids))}
      onReorderRepository={repoOrder.saveOrder}
      onNewGroup={() => editor.startNew()}
      view={groupsView}
      onLinkRepository={(linking, linked) => {
        if (repository === null) return;
        saved.changeGroups((current) =>
          current.map((group) =>
            group.id === linking.id ? withRepositoryLink(group, repository, linked) : group,
          ),
        );
        const stillLinked = linksToRepository(
          withRepositoryLink(linking, repository, linked).repos,
          repository,
        );
        if (!stillLinked) repoOrder.forget([linking.id]);
      }}
    />
  );

  if (pullRequest === null) {
    return (
      <main className="popup">
        {header}
        {firstRun ? (
          <FirstRunIntro onPullRequest={false} onNewGroup={() => editor.startNew()} />
        ) : (
          <>
            <p className="banner">
              <span>Open a pull request to request reviews.</span>
              <small>You can still arrange, edit and create groups here.</small>
            </p>
            {groupsTab(NOT_A_TAB)}
          </>
        )}
        {strip}
      </main>
    );
  }

  if (rememberedTab === null && !firstRun) {
    return (
      <main className="popup" aria-busy="true">
        {header}
      </main>
    );
  }
  const tab = rememberedTab ?? "groups";

  const selection: Selection = {
    groups: groups.filter((group) => ticks.groups.includes(group.id)),
    people: ticks.people,
  };
  const plan = planSelection(selection, refresh === "idle" ? (reviews ?? NO_REVIEWS) : NO_REVIEWS);
  const clearTicks = () => changeTicks((current) => ({ ...current, ...NO_TICKED }));
  const untickSent = (sent: Selection) =>
    changeTicks((current) => ({
      ...current,
      groups: current.groups.filter((id) => !sent.groups.some((group) => group.id === id)),
      people: current.people.filter((login) => !isTicked(sent.people, login)),
    }));
  const showingGroups = tab === "groups" && !firstRun;
  const readProblemText =
    reviewers.state === "failed"
      ? reviewers.error
      : showingGroups && refresh === "failed"
        ? REFRESH_FAILED_NOTE
        : "";
  const readProblem = readProblemText !== "" && (
    <p className="problem" role="alert">
      {readProblemText}
    </p>
  );
  const people = (panel: TabPanel) => (
    <PeopleList
      panel={panel}
      found={found}
      directory={saved.directory}
      ticked={ticks.people}
      search={search}
      problem={reviewers.state === "ready" ? reviewers.problem : ""}
      counts={counts}
      onSearch={setSearch}
      onToggle={(login) =>
        changeTicks((current) => ({ ...current, people: toggleLogin(current.people, login) }))
      }
    />
  );

  return (
    <main className="popup">
      {header}
      {!firstRun && <Tabs tab={tab} groupCount={groups.length} onChoose={chooseTab} />}
      {readProblem}
      {showingGroups ? (
        groupsTab(tabPanelProps("groups"))
      ) : (
        <>
          {firstRun && <FirstRunIntro onPullRequest onNewGroup={() => editor.startNew()} />}
          {people(firstRun ? NOT_A_TAB : tabPanelProps("people"))}
        </>
      )}
      {strip}
      <SelectionFooter
        selection={selection}
        plan={plan}
        idleText={idleText(firstRun, showingGroups)}
        firstRun={firstRun}
        busy={requests.busy?.key === SELECTION_BUSY}
        locked={requests.busy !== null}
        actions={{
          onClear: clearTicks,
          onRequest: (reRequest) =>
            void requests
              .send(SELECTION_BUSY, selection, reRequest, describeSelection(selection))
              .then((sent) => sent && untickSent(selection)),
          onSaveAsGroup:
            selection.groups.length === 0 && selection.people.length > 0
              ? () => editor.startNew(selection.people, true)
              : null,
        }}
      />
    </main>
  );
}
