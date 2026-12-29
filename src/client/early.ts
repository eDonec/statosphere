// `$` is what waits for the handlers of a chosen radio button.
type Control = HTMLInputElement & { $?: () => void };
type Bound = string | number | boolean | null | undefined;
// The type of a run is "input" or "change", and only the first is above "d".
type Meeting = readonly [control: Control, bound: Bound, ...runs: (readonly [type: string, run: (event: Event) => unknown])[]];
type Key = "value";

// A boolean is a tick, and the types below say `value` for both.
const keyOf = (bound: Bound): Key => (bound === !!bound ? "checked" : "value") as Key;

const put = (el: Control, bound: Bound): void => {
  const key = keyOf(bound);
  // biome-ignore lint/suspicious/noDoubleEquals: `1.` in a number field is 1, as in a flush
  if (bound != null && el[key] != bound) el[key] = bound as string;
};

// Calls the handlers of each control that holds neither what the page was built with nor what is bound, then writes what is bound.
// Says whether one waits, and calls `later` for it: a radio for the one the visitor chose, a text field for the `change` of the browser.
export const meet = (meetings: () => readonly Meeting[], restored?: number, later?: () => void): number => {
  const waits = new Set<Control>();
  const write = (): void => {
    for (const [el, bound] of meetings()) if (!waits.has(el)) put(el, bound);
  };
  meetings().flatMap(([el, bound, ...runs]) => {
    const key = keyOf(bound);
    const typing = el.matches(":focus") && /^(te|sea|[upen])/.test(el.type);
    if (bound == null || !el.isConnected || (restored && !typing && (!el.name || document.getElementsByName(el.name)[1]))) return [];
    const chosen = bound === true && !el.checked && (el.form ?? document).querySelector<Control>(`[type=radio][name=${JSON.stringify(el.name)}]:checked:not([checked])`);
    // It may hold something else than what it is given: a range rounds, an email is trimmed.
    const form = document.createElement("form");
    form.append(el.cloneNode(true));
    form.reset();
    const [copy] = form as unknown as [Control];
    const first = copy[key];
    copy[key] = bound as string;
    if (!chosen && [first, copy[key]].includes(el[key])) return [];
    const now = chosen ? [] : runs.filter(([type]) => type > "d" || !typing);
    if (!now[0]) {
      waits.add(el);
      const late = (): void => {
        waits.delete(el);
        (later ?? write)();
      };
      if (chosen) chosen.$ = late;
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

// The same for a row, which writes no control while `hold` has said 0. A browser puts values back by name, and those of one name by order,
// so then only a control with a name of its own is told, since the list may have had other rows when the visitor left.
export const meetRow = (meetings: () => readonly Meeting[], hold: (on: number) => void): void => {
  const take = (then: (run: () => void) => unknown): void => {
    hold(0);
    then(() => {
      meet(meetings, performance.navigation.type);
      hold(1);
    });
  };
  take(queueMicrotask);
  addEventListener("pageshow", () => take(setTimeout), { once: true });
};
