import { READ_LAST_REQUEST, readLastRequestReplySchema, type LastRequest } from "../messages";
import { pageMessenger } from "../pageMessenger";
import type { PopupTab } from "./activeTab";

const lastRequestIn = (raw: unknown): LastRequest | null => {
  const reply = readLastRequestReplySchema.safeParse(raw);
  return reply.success && reply.data.ok ? reply.data.lastRequest : null;
};

export const readLastRequestInTab = (
  { id, session }: PopupTab,
  pullRequest: string,
): Promise<LastRequest | null> =>
  pageMessenger.sendMessage(READ_LAST_REQUEST, { session, pullRequest }, id).then(lastRequestIn, () => null);
