export type DropEdge = "before" | "after";

export type MoveDirection = "up" | "down";

export const moveNextTo = (
  order: readonly string[],
  moved: string,
  target: string,
  edge: DropEdge,
): string[] => {
  if (moved === target || !order.includes(moved) || !order.includes(target)) return [...order];
  const without = order.filter((id) => id !== moved);
  const targetIndex = without.indexOf(target);
  without.splice(edge === "before" ? targetIndex : targetIndex + 1, 0, moved);
  return without;
};

export const moveWithinShown = (
  order: readonly string[],
  shown: readonly string[],
  moved: string,
  direction: MoveDirection,
): string[] => {
  const index = shown.indexOf(moved);
  const target = shown[direction === "up" ? index - 1 : index + 1];
  if (index === -1 || target === undefined) return [...order];
  return moveNextTo(order, moved, target, direction === "up" ? "before" : "after");
};
