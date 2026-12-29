import type { Meet } from "./early.ts";

type Link = { dataset?: DOMStringMap; $early?: Meet; $wait?: () => void };

const none: Meet = () => 0;

// What runs the handlers of an instance, once all that gives it values and handlers has started. `run` is called then.
export const ready = (link: Link, run: () => void): Meet | undefined => {
  link.$wait ??= run;
  return link.dataset?.o == null ? none : link.$early;
};

export const wake = (link: Link, meet: Meet = none): void => {
  link.$early = meet;
  link.$wait?.();
};
