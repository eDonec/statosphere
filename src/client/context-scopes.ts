import type { Shared } from "./store.ts";

type Contexts = Readonly<Record<string, Shared>>;
// `$<id>` holds what a walk from the element found, so what stands beside it walks no further than to there.
type Root = Element & { $provides?: Contexts; $near?: Root };

export const provide = (root: Root, contexts: Contexts): unknown => {
  root.$provides = contexts;
  return root;
};

export const scope = (at: Root, id: string): Root | undefined => {
  const near = `$${id}` as "$near";
  const passed = [at];
  for (let ended = 0, found: Root | undefined, before: Element | null; at; ) {
    before = at.previousElementSibling;
    at = (before ?? at.parentElement) as Root;
    if (!before) passed.push(at);
    if (at && (!before || at.localName === "template"))
      if (at.matches(`[data-x~='/${id}']`)) ended++;
      else if (at.matches(`[data-c=${id}],[data-x~=${id}]`) && !ended--) found = at;
    if (!ended && at?.[near]?.isConnected) found = at[near];
    if (found) {
      for (at of passed) at[near] = found;
      return found;
    }
  }
};

export const consume = (root: Element, id: string): Shared => (scope(root, id) as Required<Root>).$provides[id] as Shared;
