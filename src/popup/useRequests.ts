import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useEffectEvent, useRef, useState } from "react";
import {
  describeRemoval,
  nobodyRequested,
  type LastRequest,
  type LookUpGroupReply,
  type RemoveReviewersReply,
  type RequestReviewReply,
} from "../messages";
import type { OpenRequestCounter } from "./openRequestCounter";
import type { KeptOutcome, PullRequestMemory, Sending, StripMessage } from "./pullRequestMemory";
import { describeSend, resolveRequest, type Selection } from "./requestPlan";
import type { AskedBefore, RotationStore } from "./rotation";
import { isTicked } from "./selection";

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

const showing = (message: StripMessage, askedBefore: AskedBefore = {}): KeptOutcome => ({
  message,
  askedBefore,
  sending: null,
});

const sameMembers = (a: readonly string[], b: readonly string[]): boolean =>
  a.length === b.length && a.every((login) => isTicked(b, login));

type AnsweredRequest = LastRequest & { reply: RequestReviewReply };

const answersTheSend = (last: LastRequest | null, sending: Sending): last is AnsweredRequest =>
  last !== null &&
  last.reply !== null &&
  last.receivedAt >= sending.sentAt &&
  sameMembers(last.members, sending.members);

const askedBeforeOf = (askedBefore: AskedBefore, logins: readonly string[]): AskedBefore =>
  Object.fromEntries(Object.entries(askedBefore).filter(([login]) => isTicked(logins, login)));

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
  const [kept, setKept] = useState<KeptOutcome | null>(null);
  const mounted = useRef(true);
  const touched = useRef(false);
  const latest = useRef<KeptOutcome | null>(null);
  const recordingOf = useRef<{ shown: KeptOutcome; recording: Promise<AskedBefore> } | null>(null);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  const display = (next: KeptOutcome | null) => {
    touched.current = true;
    latest.current = next;
    setKept(next);
  };

  const keep = (next: KeptOutcome | null) => {
    display(next);
    if (pullRequest !== null) void memory.saveOutcome(pullRequest, next).catch(() => undefined);
  };

  const afterWriting = async (added: string[], gone: string[]): Promise<AskedBefore> => {
    if (gone.length > 0) onGone(gone);
    openRequests.bump(added);
    const askedBefore = await rotation.record(added).catch((): AskedBefore => ({}));
    onWritten();
    return askedBefore;
  };

  const finishSend = async (reply: RequestReviewReply, sending: Sending): Promise<boolean> => {
    if (!reply.ok) {
      keep(showing(problem(reply.error)));
      return false;
    }
    const shown = showing({
      ...describeSend(reply.outcome, sending.label, sending.picks),
      tone: "done",
      removable: reply.outcome.added,
    });
    keep(shown);
    const recording = afterWriting(reply.outcome.added, reply.outcome.gone);
    recordingOf.current = { shown, recording };
    const askedBefore = await recording;
    if (latest.current === shown) keep({ ...shown, askedBefore });
    return true;
  };

  const recoverSend = async (sending: Sending, open: string) => {
    const last = await memory.readLastRequest(open).catch(() => null);
    if (touched.current || !mounted.current || !answersTheSend(last, sending)) return;
    await finishSend(last.reply, sending);
  };

  const showStored = useEffectEvent((stored: KeptOutcome | null, open: string) => {
    if (touched.current || stored === null) return;
    latest.current = stored;
    setKept(stored);
    if (stored.sending !== null) void recoverSend(stored.sending, open);
  });

  useEffect(() => {
    if (pullRequest === null) return;
    memory.loadOutcome(pullRequest).then(
      (stored) => showStored(stored, pullRequest),
      () => undefined,
    );
  }, [memory, pullRequest]);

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
    keep(null);
    const resolved = await resolve(selection, reRequest);
    if (!mounted.current) return false;
    if (!resolved.ok) {
      setBusy(null);
      keep(showing(problem(resolved.error)));
      return false;
    }
    if (resolved.members.length === 0) {
      setBusy(null);
      keep(
        showing({ ...describeSend(nobodyRequested(), label, resolved.picks), tone: "done", removable: [] }),
      );
      return false;
    }
    const sending: Sending = { label, members: resolved.members, picks: resolved.picks, sentAt: Date.now() };
    await memory
      .saveOutcome(pullRequest, { ...showing(closedWhileSending(label)), sending })
      .catch(() => undefined);
    const reply = await requestReview(resolved.members, resolved.reRequest);
    if (!mounted.current) return false;
    setBusy(null);
    return finishSend(reply, sending);
  };

  const askedBeforeOnceRecorded = (removing: KeptOutcome): Promise<AskedBefore> =>
    recordingOf.current?.shown === removing
      ? recordingOf.current.recording
      : Promise.resolve(removing.askedBefore);

  const remove = async (): Promise<void> => {
    const removing = latest.current;
    if (removing === null || removing.message.removable.length === 0) return;
    setBusy({ key: REMOVE_BUSY, label: "" });
    const reply = await removeReviewers(removing.message.removable);
    setBusy(null);
    if (!reply.ok) {
      keep({ ...removing, message: { ...removing.message, details: reply.error, tone: "problem" } });
      return;
    }
    keep(showing({ headline: describeRemoval(reply.outcome), details: "", tone: "done", removable: [] }));
    openRequests.unbump(reply.outcome.removed);
    const askedBefore = await askedBeforeOnceRecorded(removing);
    await rotation.restore(askedBeforeOf(askedBefore, reply.outcome.removed)).catch(() => undefined);
    onWritten();
  };

  return { busy, message: kept?.message ?? null, send, remove, dismiss: () => keep(null) };
};
