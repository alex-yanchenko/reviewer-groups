import * as z from "zod/mini";
import { memberSchema } from "../groups/group";
import type { StoredItem } from "./storedItems";

const groupEditSchema = z.object({
  groupId: z.nullable(z.string()),
  name: z.string(),
  members: z.array(memberSchema),
  ask: z.string(),
  repos: z.string(),
  fromTicks: z.boolean(),
});

export type GroupEdit = z.infer<typeof groupEditSchema>;

const draftSchema = z.object({ editing: z.nullable(groupEditSchema) });

export type Draft = z.infer<typeof draftSchema>;

export const EMPTY_DRAFT: Draft = { editing: null };

export const loadDraft = async (item: StoredItem): Promise<Draft> => {
  const result = draftSchema.safeParse(await item.getValue());
  return result.success ? result.data : EMPTY_DRAFT;
};

export const saveDraft = (item: StoredItem, draft: Draft): Promise<void> => item.setValue(draft);
