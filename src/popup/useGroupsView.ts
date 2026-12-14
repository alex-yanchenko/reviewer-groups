import { useState } from "react";

export interface RememberedScroll {
  remember: (top: number) => void;
  recall: () => number;
}

export interface GroupsView {
  filter: string;
  setFilter: (filter: string) => void;
  editingList: boolean;
  setEditingList: (editing: boolean) => void;
  scroll: RememberedScroll;
}

const rememberedScroll = (): RememberedScroll => {
  let remembered = 0;
  return {
    remember: (top) => {
      remembered = top;
    },
    recall: () => remembered,
  };
};

export const useGroupsView = (): GroupsView => {
  const [filter, setFilter] = useState("");
  const [editingList, setEditingList] = useState(false);
  const [scroll] = useState(rememberedScroll);
  return { filter, setFilter, editingList, setEditingList, scroll };
};
