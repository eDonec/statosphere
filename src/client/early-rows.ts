import type { Control, meet, Meeting } from "./early.ts";

// The same for a row, which writes no control while `hold` has said 0. A browser puts values back by name, and those of one name by order,
// so then only a control with a name of its own is told, since the list may have had other rows when the visitor left.
export const meetRow = (run: typeof meet, meetings: () => readonly Meeting[], hold: (on: number) => void, chosen?: (el: Control) => Control | null): void => {
  const take = (then: (wait: () => void) => unknown): void => {
    hold(0);
    then(() => {
      run(meetings, performance.navigation.type, undefined, chosen);
      hold(1);
    });
  };
  take(queueMicrotask);
  addEventListener("pageshow", () => take(setTimeout), { once: true });
};
