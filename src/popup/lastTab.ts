import * as z from "zod/mini";
import type { StoredItem } from "./storedItems";

const popupTabSchema = z.enum(["groups", "people"]);

export type PopupTab = z.infer<typeof popupTabSchema>;

export interface TabStore {
  load(): Promise<PopupTab>;
  save(tab: PopupTab): Promise<void>;
}

export const loadLastTab = async (item: StoredItem): Promise<PopupTab> => {
  const tab = popupTabSchema.safeParse(await item.getValue());
  return tab.success ? tab.data : "groups";
};

export const saveLastTab = (item: StoredItem, tab: PopupTab): Promise<void> => item.setValue(tab);
