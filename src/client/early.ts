type Control = HTMLElement & { type: string; checked: boolean; value: string; defaultChecked?: boolean; defaultValue?: string; options?: ArrayLike<HTMLOptionElement> };
type Bound = string | number | boolean | null | undefined;
type Meeting = readonly [control: Control, bound: Bound, ...runs: (readonly [type: string, run: (event: Event) => unknown])[]];
type Link = { dataset?: DOMStringMap; $early?: true | (() => void) };

const differs = ({ checked, value }: Pick<Control, "checked" | "value">, bound: Bound): boolean =>
  bound != null && !Object.is(typeof bound === "boolean" ? checked : typeof bound === "number" ? +value : value, bound);

const first = (el: Control): string | undefined => (el.options ? (el.querySelector<HTMLOptionElement>("option[selected]") ?? el.options[0])?.value : el.defaultValue);

const put = (el: Control, { checked, value }: Pick<Control, "checked" | "value">, bound: Bound): void => {
  if (typeof bound === "boolean") el.checked = checked;
  else if (el.value !== value) el.value = value;
};

// Calls the handlers of each control that holds neither what the page was built with nor what is bound, and says whether a radio has to wait for another one of its group.
export const meet = (meetings: readonly Meeting[]): boolean => {
  let waits = false;
  const found = meetings.flatMap(([el, bound, ...runs]) => {
    const { checked, value } = el;
    const flips = typeof bound === "boolean";
    if (!el.isConnected || !differs(el, bound) || (flips ? checked === el.defaultChecked : value === first(el))) return [];
    if (flips && !checked && el.type === "radio") {
      waits = true;
      return [];
    }
    return [{ el, bound, held: { checked, value }, runs }];
  });
  for (const { el, bound, held, runs } of found) {
    for (const [type, run] of runs) {
      put(el, held, bound);
      run.call(el, Object.defineProperties(new Event(type), { target: { value: el }, currentTarget: { value: el } }));
    }
  }
  return waits;
};

// The same for a row, which the first pass of its list writes before its handlers can run.
export const meetRow = (meetings: () => readonly Meeting[]): void => {
  const held = meetings().map(([{ checked, value }]) => ({ checked, value }));
  const run = (): void => {
    meet(meetings());
    for (const [el, bound] of meetings()) {
      if (typeof bound === "boolean") el.checked = bound;
      else if (differs(el, bound)) el.value = `${bound}`;
    }
  };
  queueMicrotask(() => {
    for (const [at, [el, bound]] of meetings().entries()) put(el, held[at] as Control, bound);
    run();
  });
  addEventListener("pageshow", run, { once: true });
};

// Whether what gives an instance its values and handlers has started. `run` is called when it has.
export const ready = (link: Link, run?: () => void): boolean => {
  link.$early ??= link.dataset?.o == null || run;
  return link.$early === true;
};

export const wake = (link: Link): void => {
  const run = link.$early;
  link.$early = true;
  if (typeof run === "function") run();
};
