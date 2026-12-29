import type { Control, Meet, Meeting } from "./early.ts";

type Row = Control & { $bound?: () => Meeting; $held?: boolean; options?: unknown; selectedIndex?: number };

const all = <Found extends Element>(root: Element, selector: string): Found[] => [...root.querySelectorAll<Found>(selector)];

const touched = (el: Row): unknown =>
  el.options ? (el.selectedIndex as number) - (all<HTMLOptionElement>(el, "[selected]").at((el.multiple as unknown as number) - 1)?.index ?? -((el.multiple as unknown as number) | ((el.size > 1) as unknown as number))) : /ck|di/.test(el.type) ? el.checked !== el.defaultChecked : el.value !== el.defaultValue;

// Rows are made at the first pass of their list, which costs time for each. So `pass` runs at the start only where a control has changed.
export const meetRows = (meet: Meet, root: Element, pass: () => void): void => {
  const found = all<Row>(root, "input,select,textarea");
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
