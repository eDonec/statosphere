type Link = { dataset?: DOMStringMap; $early?: true | (() => void) };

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
