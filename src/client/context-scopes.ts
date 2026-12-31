import type { Shared } from "./store.ts";

type Contexts = Readonly<Record<string, Shared>>;
// `$<id>` holds what a walk from the element found, so what stands beside it walks no further than to there.
type Root = Element & { $provides?: Contexts; $near?: Found; content?: unknown };
type Found = Root | null | undefined;

export const provide = (root: Root, contexts: Contexts): unknown => {
  root.$provides = contexts;
  return root;
};

export const scope = (at: Root, id: string): Found => {
  const near = `$${id}` as "$near";
  const own = `[data-c=${id}],[data-x~=${id}]`;
  let ended = 0;
  let found: Found;
  for (let one = at.previousElementSibling as Root | null; one && !found; one = one.previousElementSibling)
    if (one.matches(`[data-x~='/${id}']`)) ended++;
    else if (one.content && one.matches(own))
      if (ended) ended--;
      else found = one;
    else if (!ended && one[near]?.isConnected) found = one[near];
  const above: Root | null = at.parentElement;
  found ||= above && (above.matches(own) ? above : scope(above, id));
  at[near] = found;
  return found;
};

export const consume = (root: Element, id: string): Shared => (scope(root, id) as Required<Root>).$provides[id] as Shared;
