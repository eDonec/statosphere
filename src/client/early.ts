type Control = HTMLInputElement & { options?: ArrayLike<HTMLOptionElement>; $late?: () => void };
type Bound = string | number | boolean | null | undefined;
type Meeting = readonly [control: Control, bound: Bound, ...runs: (readonly [type: string, run: (event: Event) => unknown])[]];
type Link = { dataset?: DOMStringMap; $early?: true | (() => void) };
type Key = "value";

// A boolean is a tick, and the types below say `value` for both.
const keyOf = (bound: Bound): Key => (typeof bound === "boolean" ? "checked" : "value") as Key;

const put = (el: Control, bound: Bound): void => {
  if (bound != null && el[keyOf(bound)] !== bound) el[keyOf(bound)] = bound as string;
};

// Whether nobody touched the control. It may hold something else than what it is given: a range rounds, an email is trimmed.
const isAsGiven = (el: Control, key: Key, bound: Bound): boolean => {
  const copy = el.cloneNode(true) as Control;
  const first = el.options ? (el.querySelector<HTMLOptionElement>("[selected]") ?? el.options[0])?.value : key === "value" ? el.defaultValue : el.defaultChecked;
  return [bound, first].some((value) => {
    copy[key] = value as string;
    return copy[key] === el[key];
  });
};

// Calls the handlers of each control that holds neither what the page was built with nor what is bound. Says whether a radio waits for the one of its group that the visitor chose, which calls `later`.
export const meet = (meetings: readonly Meeting[], later?: () => void): boolean => {
  let waits = false;
  const found = meetings.flatMap(([el, bound, ...runs]) => {
    const key = keyOf(bound);
    if (bound == null || isAsGiven(el, key, bound)) return [];
    const one = bound === true && (el.form ?? document).querySelector<Control>(`[type=radio][name=${JSON.stringify(el.name)}]:checked`);
    if (one) {
      const others = one.$late;
      waits = true;
      one.$late = () => {
        others?.();
        later?.();
      };
      return [];
    }
    return runs.map((run) => [el, el[key], ...run] as const);
  });
  for (const [el, held, type, run] of found) {
    put(el, held);
    const target = { value: el };
    try {
      run.call(el, Object.defineProperties(new (type === "input" ? InputEvent : Event)(type), { target, currentTarget: target }));
    } catch (error) {
      reportError(error);
    }
    el.$late?.();
  }
  return waits;
};

// The same for a row, which the first pass of its list writes before its handlers can run.
export const meetRow = (meetings: () => readonly Meeting[]): void => {
  const take = (then: (run: () => void) => unknown): void => {
    const held = meetings().map(([{ checked, value }]) => ({ checked, value }));
    then(() => {
      meetings().forEach(([el, bound], at) => {
        put(el, held[at]?.[keyOf(bound)]);
      });
      meet(meetings());
      for (const [el, bound] of meetings()) put(el, bound);
    });
  };
  take(queueMicrotask);
  addEventListener("pageshow", () => take(setTimeout));
};

// Whether what gives an instance its values and handlers has started. `run` is called when it has.
export const ready = (link: Link, run?: () => void): boolean => {
  link.$early ??= link.dataset?.o == null || run;
  return link.$early === true;
};

export const wake = (link: Link): void => {
  const run = link.$early;
  link.$early = true;
  (run as { call?: () => void } | undefined)?.call?.();
};
