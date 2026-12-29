import type { Control, Meet, Meeting } from "./early.ts";

type Row = Control & { $bound?: () => Meeting; $held?: boolean; options?: HTMLOptionsCollection; selectedIndex?: number };

const touched = (el: Row): unknown =>
  el.options ? (el.selectedIndex as number) - Math.max(el.size > 1 ? -1 : 0, [...el.options].findLastIndex((option) => option.defaultSelected)) : /^ch|dio/.test(el.type) ? el.checked !== el.defaultChecked : el.value !== el.defaultValue;

// Rows are made at the first pass of their list, which costs time for each. So `pass` runs at the start only where a control has changed.
export const meetRows = (meet: Meet, root: Element, pass: () => void): void => {
  const found = [...root.querySelectorAll<Row>("input,select,textarea")];
  const hold = (held: boolean): void => {
    for (const el of found) el.$held = held;
  };
  if (!found.some(touched)) return;
  hold(true);
  try {
    pass();
    meet(() => found.flatMap((el) => (el.$bound ? [el.$bound()] : [])));
  } finally {
    hold(false);
  }
};
