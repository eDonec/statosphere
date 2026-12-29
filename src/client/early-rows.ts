import type { Control, Meet, Meeting } from "./early.ts";

type Row = Control & { $bound?: () => Meeting; $held?: boolean; options?: HTMLOptionsCollection; selectedIndex?: number };

const touched = (el: Row): unknown =>
  el.options ? (el.selectedIndex as number) - Math.max(-((el.multiple as unknown as number) | ((el.size > 1) as unknown as number)), [...el.options].findIndex((option) => option.defaultSelected)) : /^ch|dio/.test(el.type) ? el.checked !== el.defaultChecked : el.value !== el.defaultValue;

// Rows are made at the first pass of their list, which costs time for each. So `pass` runs at the start only where a control has changed.
export const meetRows = (meet: Meet, root: Element, pass: () => void): void => {
  const found = [...root.querySelectorAll<Row>("input,select,textarea")];
  const hold = (held: boolean): unknown => found.map((el) => (el.$held = held));
  if (!found.some(touched)) return;
  hold(true);
  try {
    pass();
    meet(() => found.map((el) => el.$bound?.()).filter((met) => met) as Meeting[]);
  } finally {
    hold(false);
  }
};
