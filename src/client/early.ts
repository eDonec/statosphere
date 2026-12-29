// `$` is what waits for the handlers of a chosen radio button.
export type Control = HTMLInputElement & { $?: () => void };
type Bound = string | number | boolean | null | undefined;
// The type of a run is "input" or "change", and only the first is above "d".
export type Meeting = readonly [control: Control, bound: Bound, ...runs: (readonly [type: string, run: (event: Event) => unknown])[]];
type Key = "value";

// A boolean is a tick, and the types below say `value` for both.
const keyOf = (bound: Bound): Key => (bound === !!bound ? "checked" : "value") as Key;

// biome-ignore lint/suspicious/noDoubleEquals: `1.` in a number field is 1, as in a flush
const same = (el: Control, bound: Bound): boolean => bound == null || el[keyOf(bound)] == bound;

const put = (el: Control, bound: Bound): void => {
  if (!same(el, bound)) el[keyOf(bound)] = bound as string;
};

// Calls the handlers of each control that holds neither what the page was built with nor what is bound, then writes what is bound.
// `chosen` finds the radio button that a visitor picked in the group of one that is bound.
// Says whether one waits, and calls `later` for it: a radio for the one the visitor chose, a text field for the `change` of the browser.
export const meet = (meetings: () => readonly Meeting[], restored?: number, later?: () => void, chosen?: (el: Control) => Control | null): number => {
  const waits = new Set<Control>();
  const write = (): void => {
    for (const [el, bound] of meetings()) if (!waits.has(el)) put(el, bound);
  };
  meetings().flatMap(([el, bound, ...runs]) => {
    const key = keyOf(bound);
    if (same(el, bound)) return [];
    const typing = el.matches(":focus") && /^(te|sea|[upen])/.test(el.type);
    if (!el.isConnected || (restored && !typing && (!el.name || document.getElementsByName(el.name)[1]))) return [];
    const other = bound === true && chosen?.(el);
    // It may hold something else than what it is given: a range rounds, an email is trimmed.
    const form = document.createElement("form");
    form.append(el.cloneNode(true));
    form.reset();
    const [copy] = form as unknown as [Control];
    const first = copy[key];
    copy[key] = bound as string;
    if (!other && [first, copy[key]].includes(el[key])) return [];
    const now = other ? [] : runs.filter(([type]) => type > "d" || !typing);
    if (!now[0]) {
      waits.add(el);
      const late = (): void => {
        waits.delete(el);
        (later ?? write)();
      };
      if (other) other.$ = late;
      else el.addEventListener("blur", late, { once: true });
    }
    return now.map((run) => [el, el[key], ...run] as const);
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
  write();
  return waits.size;
};
