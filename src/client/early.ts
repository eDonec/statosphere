export type Control = HTMLInputElement & { $waits?: boolean; $?: () => void };
type Bound = string | number | boolean | null | undefined;
type Run = readonly [type: string, run: (event: Event) => unknown];
// The type of a run is "input" or "change", and only the first is above "d".
export type Meeting = readonly [control: Control, bound: Bound, ...runs: Run[]];
export type Meet = (meetings: () => readonly Meeting[], later?: () => void) => number;
// The runs to call now. `still` says that the control holds what the page or the state gave it.
export type Judge = (still: boolean, el: Control, bound: Bound, runs: readonly Run[], later: () => void) => readonly Run[];
type Key = "value";

// A boolean is a tick, and the types below say `value` for both.
const keyOf = (bound: Bound): Key => (bound === !!bound ? "checked" : "value") as Key;

// `1.` in a number field is 1, as in a flush.
const same = (el: Control, bound: Bound): boolean => bound == null || Object.is(typeof bound === "number" ? +el.value : el[keyOf(bound)], bound);

const put = (el: Control, bound: Bound): void => {
  if (!same(el, bound)) el[keyOf(bound)] = bound as string;
};

export const meet = (meetings: () => readonly Meeting[], later?: () => void, judge?: Judge): number => {
  // Writes what is bound to all but those that wait, and counts these.
  const write = (): number => meetings().filter(([el, bound]) => el.$waits || put(el, bound)).length;
  const found = meetings().filter(([el, bound]) => !same(el, bound));
  if (!found[0]) return 0;
  found.flatMap(([el, bound, ...runs]) => {
    if (!el.isConnected) return [];
    const key = keyOf(bound);
    // It may hold something else than what it is given: a range rounds, an email is trimmed.
    const form = document.createElement("form");
    form.append(el.cloneNode(true));
    form.reset();
    const [copy] = form as unknown as [Control];
    const first = copy[key];
    copy[key] = bound as string;
    const still = [first, copy[key]].includes(el[key]);
    return (judge ? judge(still, el, bound, runs, later ?? write) : still ? [] : runs).map((run) => [el, el[key], ...run] as const);
  }).forEach(([el, held, type, run]) => {
    put(el, held);
    const target = { value: el };
    try {
      run.call(el, Object.defineProperties(new (type > "d" ? InputEvent : Event)(type), { target, currentTarget: target }));
    } catch (error) {
      reportError(error);
    }
    el.$?.();
  });
  return write();
};
