import { QueryClientProvider } from "@tanstack/react-query";
import pWaitFor from "p-wait-for";
import { useState } from "react";
import type { Group } from "../src/groups/group";
import type { StorageArea, StoredGroups } from "../src/groups/storage";
import type {
  ListReviewersReply,
  LookUpGroupReply,
  RequestReviewReply,
  ReviewerCandidate,
  ReviewState,
} from "../src/messages";
import { App } from "../src/popup/App";
import { EMPTY_DIRECTORY } from "../src/popup/directory";
import type { Draft } from "../src/popup/draft";
import type { PopupTab } from "../src/popup/lastTab";
import { OpenRequestCounter } from "../src/popup/openRequestCounter";
import { pullRequestMemory, type KeptOutcome, type Ticks } from "../src/popup/pullRequestMemory";
import { createPopupQueryClient } from "../src/popup/queryClient";

export const PULL_REQUEST = "northwind/storefront#482";

export interface Person {
  login: string;
  name: string;
  color: string;
  requested?: boolean;
  review?: ReviewState;
}

const avatarFor = ({ login, name, color }: Person): string => {
  const team = login.includes("/");
  const initials = name
    .split(" ")
    .map((word) => word[0] ?? "")
    .join("")
    .slice(0, 2)
    .toUpperCase();
  const shape = team
    ? `<rect width="40" height="40" rx="8" fill="${color}"/>`
    : `<circle cx="20" cy="20" r="20" fill="${color}"/>`;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 40 40">${shape}<text x="20" y="25" text-anchor="middle" font-family="Helvetica,Arial,sans-serif" font-size="15" font-weight="600" fill="#fff">${initials}</text></svg>`;
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
};

const toCandidate = (person: Person): ReviewerCandidate => ({
  login: person.login,
  description: person.name,
  avatarUrl: avatarFor(person),
  available: true,
  reviewState: person.review ?? null,
  team: person.login.includes("/"),
  requested: person.requested ?? false,
});

export const group = (id: string, name: string, members: string[], options: Partial<Group> = {}): Group => ({
  id,
  name,
  members,
  ...options,
});

class SceneElementMissingError extends Error {
  override readonly name = "SceneElementMissingError";
  constructor(elementName: string) {
    super(`The scene never showed "${elementName}".`);
  }
}

const findButton = (name: string) =>
  [...document.querySelectorAll("button")].find(
    (button) => button.textContent === name || button.getAttribute("aria-label") === name,
  );

export const waitForButton = async (name: string): Promise<HTMLButtonElement> => {
  await pWaitFor(() => findButton(name) !== undefined, { interval: 20, timeout: 3000 });
  const button = findButton(name);
  if (button === undefined) throw new SceneElementMissingError(name);
  return button;
};

export const waitForText = (text: string) =>
  pWaitFor(() => document.body.textContent?.includes(text) ?? false, { interval: 20, timeout: 3000 });

export const waitForElement = async <Found extends Element>(selector: string): Promise<Found> => {
  const find = () => document.querySelector<Found>(selector);
  await pWaitFor(() => find() !== null, { interval: 20, timeout: 3000 });
  const found = find();
  if (found === null) throw new SceneElementMissingError(selector);
  return found;
};

export const typeInto = (input: HTMLInputElement, value: string) => {
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set?.call(input, value);
  input.dispatchEvent(new Event("input", { bubbles: true }));
};

export const waitForInput = (label: string): Promise<HTMLInputElement> =>
  waitForElement<HTMLInputElement>(`input[aria-label="${label}"]`);

export const settle = () => new Promise((resolve) => setTimeout(resolve, 400));

const memoryArea = (initial: Record<string, unknown>): StorageArea => {
  const stored = { ...initial };
  return {
    get: (key) => Promise.resolve(key === null ? { ...stored } : { [key]: stored[key] }),
    set: (items) => {
      Object.assign(stored, items);
      return Promise.resolve();
    },
    remove: () => Promise.resolve(),
  };
};

const RECENT_REPOSITORIES = [
  "northwind/storefront",
  "northwind/search-service",
  "acme/billing",
  "acme/ledger-api",
  "northwind/mobile-app",
  "acme/checkout",
];

const never = <Value,>() => new Promise<Value>(() => undefined);

export type StoredState = StoredGroups | "loading" | "unloadable";

export interface FakePopupProps {
  pullRequest: string | null;
  people: Person[];
  stored: StoredState;
  tab: PopupTab;
  ticks: Ticks;
  draft: Draft;
  outcome?: KeptOutcome;
  recentRepositories?: string[];
  listError?: string;
  openRequests?: Record<string, number>;
  requestReview?: () => Promise<RequestReviewReply>;
}

const loadGroups = (stored: StoredState): Promise<StoredGroups> => {
  if (stored === "loading") return never();
  if (stored === "unloadable") return Promise.reject(new Error("Chrome storage refused the read."));
  return Promise.resolve(stored);
};

const listReviewersOf =
  (people: Person[], listError: string | undefined) =>
  (query: string): Promise<ListReviewersReply> => {
    if (listError !== undefined) return Promise.resolve({ ok: false, error: listError });
    const needle = query.toLowerCase();
    const found = people.filter(
      (person) => person.login.includes(needle) || person.name.toLowerCase().includes(needle),
    );
    return Promise.resolve({
      ok: true,
      candidates: found.map(toCandidate),
      reviewed: people.flatMap(({ login, review }) =>
        review === undefined ? [] : [{ login, reviewState: review, requested: false }],
      ),
    });
  };

const lookUpGroupOf =
  (people: Person[]) =>
  (members: string[]): Promise<LookUpGroupReply> =>
    Promise.resolve({
      ok: true,
      author: null,
      members: members.map((member) => {
        const person = people.find(({ login }) => login === member);
        return { member, candidate: person === undefined ? null : toCandidate(person) };
      }),
    });

const nothingSent = (): Promise<RequestReviewReply> => Promise.resolve({ ok: false, error: "Not sent." });

export function FakePopup(props: FakePopupProps) {
  const { pullRequest, people, ticks, draft, tab } = props;
  const [queryClient] = useState(createPopupQueryClient);
  const [openRequests] = useState(
    () =>
      new OpenRequestCounter({
        countInTab: (login) =>
          Promise.resolve({ ok: true as const, count: props.openRequests?.[login] ?? 0 }),
        area: { get: () => Promise.resolve({}), set: () => Promise.resolve() },
        queryClient,
      }),
  );
  const remembered =
    pullRequest === null
      ? {}
      : {
          [`ticks:${pullRequest}`]: ticks,
          ...(props.outcome === undefined ? {} : { [`outcome:${pullRequest}`]: props.outcome }),
        };
  return (
    <QueryClientProvider client={queryClient}>
      <App
        store={{
          load: () => loadGroups(props.stored),
          save: () => Promise.resolve(),
          watch: () => () => undefined,
        }}
        drafts={{ load: () => Promise.resolve(draft), save: () => Promise.resolve() }}
        directory={{ load: () => Promise.resolve(EMPTY_DIRECTORY), save: () => Promise.resolve() }}
        repoOrders={{
          load: () => Promise.resolve([]),
          save: () => Promise.resolve(),
          watch: () => () => undefined,
        }}
        memory={pullRequestMemory(memoryArea(remembered))}
        lastTab={{ load: () => Promise.resolve(tab), save: () => Promise.resolve() }}
        recentRepositories={{
          load: () => Promise.resolve(props.recentRepositories ?? RECENT_REPOSITORIES),
          record: () => Promise.resolve(props.recentRepositories ?? RECENT_REPOSITORIES),
        }}
        requestReview={props.requestReview ?? nothingSent}
        listReviewers={listReviewersOf(people, props.listError)}
        lookUpGroup={lookUpGroupOf(people)}
        rotation={{
          load: () => Promise.resolve({}),
          record: () => Promise.resolve({}),
          restore: () => Promise.resolve(),
        }}
        openOptions={() => undefined}
        removeReviewers={(members) =>
          Promise.resolve({
            ok: true,
            outcome: { removed: members, notRequested: [], unconfirmed: [], dropped: [] },
          })
        }
        openRequests={openRequests}
        newId={() => "demo"}
        pullRequest={pullRequest}
      />
    </QueryClientProvider>
  );
}
