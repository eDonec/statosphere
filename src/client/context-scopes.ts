import type { Shared } from "./store.ts";

type Root = Element & { $provides?: Readonly<Record<string, Shared>> };

export const provide = (root: Root, contexts: Readonly<Record<string, Shared>>): unknown => {
  root.$provides = contexts;
  return root;
};

export const scope = (at: Element | null, id: string, ended = 0): Root | undefined => {
  for (let before: Element | null; at !== null; ) {
    before = at.previousElementSibling;
    at = before ?? at.parentElement;
    if (at === null || (before !== null && at.localName !== "template")) continue;
    if (at.matches(`[data-x~='/${id}']`)) ended++;
    else if (at.matches(`[data-c=${id}],[data-x~=${id}]`) && !ended--) return at;
  }
};

export const consume = (root: Element, id: string): Shared => (scope(root, id) as Required<Root>).$provides[id] as Shared;
