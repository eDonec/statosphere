type Receiver = (values: readonly unknown[]) => void;

const channels = new WeakMap<Element, (Receiver & { readonly call: unknown }) | (readonly unknown[] & { call?: undefined })>();

export const push = (root: Element, values: readonly unknown[]): void => {
  const found = channels.get(root);
  if (found?.call) (found as Receiver)(values);
  else channels.set(root, values);
};

export const receive = (root: Element, run: Receiver): void => {
  const waiting = channels.get(root) as readonly unknown[] | undefined;
  channels.set(root, run);
  if (waiting) run(waiting);
};
