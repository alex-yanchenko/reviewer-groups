import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import {
  describeRemoval,
  type LookUpGroupReply,
  type RemoveReviewersReply,
  type RequestReviewReply,
} from "../messages";
import type { OpenRequestCounter } from "./openRequestCounter";
import type { PullRequestMemory, StripMessage } from "./pullRequestMemory";
import { describeSend, resolveRequest, type Selection } from "./requestPlan";
import type { AskedBefore, RotationStore } from "./rotation";

export const REMOVE_BUSY = "remove";

const GROUP_LOOKUP = "group-lookup";

export interface Busy {
  key: string;
  label: string;
}

export interface RequestTools {
  requestReview: (members: string[], reRequest: string[]) => Promise<RequestReviewReply>;
  lookUpGroup: (members: string[]) => Promise<LookUpGroupReply>;
  removeReviewers: (members: string[]) => Promise<RemoveReviewersReply>;
  openRequests: OpenRequestCounter;
  rotation: RotationStore;
  memory: PullRequestMemory;
  pullRequest: string | null;
  onGone: (logins: string[]) => void;
  onWritten: () => void;
}

const problem = (text: string): StripMessage => ({
  headline: text,
  details: "",
  tone: "problem",
  removable: [],
});

const closedWhileSending = (label: string): StripMessage => ({
  headline: `The popup closed while requesting from ${label}`,
  details: "Check the Reviewers box on the pull request for what was sent.",
  tone: "running",
  removable: [],
});

export const useRequests = ({
  requestReview,
  lookUpGroup,
  removeReviewers,
  openRequests,
  rotation,
  memory,
  pullRequest,
  onGone,
  onWritten,
}: RequestTools) => {
  const queryClient = useQueryClient();
  const [busy, setBusy] = useState<Busy | null>(null);
  const [message, setMessage] = useState<StripMessage | null>(null);
  const mounted = useRef(true);
  const touched = useRef(false);
  const askedBefore = useRef<Promise<AskedBefore>>(Promise.resolve({}));

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  useEffect(() => {
    if (pullRequest === null) return;
    memory.loadOutcome(pullRequest).then(
      (stored) => {
        if (!touched.current) setMessage(stored);
      },
      () => undefined,
    );
  }, [memory, pullRequest]);

  const show = (next: StripMessage | null) => {
    touched.current = true;
    setMessage(next);
    if (pullRequest !== null) void memory.saveOutcome(pullRequest, next).catch(() => undefined);
  };

  const afterWriting = (added: string[], gone: string[]) => {
    if (gone.length > 0) onGone(gone);
    openRequests.bump(added);
    const recorded = rotation.record(added).catch((): AskedBefore => ({}));
    if (added.length > 0) askedBefore.current = recorded;
    onWritten();
  };

  const resolve = async (selection: Selection, reRequest: string[]) =>
    resolveRequest(selection, reRequest, {
      lookUp: (members) =>
        queryClient.fetchQuery({ queryKey: [GROUP_LOOKUP, members], queryFn: () => lookUpGroup(members) }),
      count: (login) => openRequests.count(login, { urgent: true }),
      lastAsked: await rotation.load().catch(() => ({})),
    });

  const send = async (
    key: string,
    selection: Selection,
    reRequest: string[],
    label: string,
  ): Promise<boolean> => {
    if (pullRequest === null) return false;
    setBusy({ key, label });
    show(null);
    const resolved = await resolve(selection, reRequest);
    if (!mounted.current) return false;
    if (!resolved.ok || resolved.members.length === 0) {
      setBusy(null);
      show(
        resolved.ok
          ? { ...problem(`Nobody new to request from ${label}`), tone: "done" }
          : problem(resolved.error),
      );
      return false;
    }
    await memory.saveOutcome(pullRequest, closedWhileSending(label)).catch(() => undefined);
    const reply = await requestReview(resolved.members, resolved.reRequest);
    setBusy(null);
    if (!reply.ok) {
      show(problem(reply.error));
      return false;
    }
    show({
      ...describeSend(reply.outcome, label, resolved.picks),
      tone: "done",
      removable: reply.outcome.added,
    });
    afterWriting(reply.outcome.added, reply.outcome.gone);
    return true;
  };

  const undoRequestRecords = async (removed: string[]): Promise<void> => {
    openRequests.unbump(removed);
    const before = await askedBefore.current;
    const removedKeys = new Set(removed.map((login) => login.toLowerCase()));
    const restoring = Object.fromEntries(Object.entries(before).filter(([login]) => removedKeys.has(login)));
    await rotation.restore(restoring).catch(() => undefined);
  };

  const remove = async (): Promise<void> => {
    if (message === null || message.removable.length === 0) return;
    const removing = message;
    setBusy({ key: REMOVE_BUSY, label: "" });
    const reply = await removeReviewers(removing.removable);
    setBusy(null);
    if (!reply.ok) {
      show({ ...removing, details: reply.error, tone: "problem" });
      return;
    }
    show({ headline: describeRemoval(reply.outcome), details: "", tone: "done", removable: [] });
    await undoRequestRecords(reply.outcome.removed);
    onWritten();
  };

  return { busy, message, send, remove, dismiss: () => show(null) };
};
