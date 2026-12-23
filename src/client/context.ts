import type { Fields, Shared } from "./store.ts";

const providers = new WeakMap<Element, Readonly<Record<string, Fields>>>();

export const provide = (root: Element, contexts: Readonly<Record<string, Shared>>): unknown => providers.set(root, contexts);

export const consume = (root: Element, id: string): Shared =>
  (providers.get(root.parentElement?.closest(`[data-x~=${id}]`) as Element) as Readonly<Record<string, Shared>>)[id] as Shared;
