export type Fields = Record<string, unknown>;

// `$` is the values and what runs when they change; every other property is a field.
export type Shared = Fields & { $: readonly [values: Fields, readers: Set<() => void>] };

export const store = (values: Fields, readers = new Set<() => void>()): Shared =>
  new Proxy(values, {
    get: (_, name: string) => (name === "$" ? [values, readers] : values[name]),
    set(_, name: string, value) {
      values[name] = value;
      for (const reader of readers) reader();
      return true;
    },
  }) as Shared;

export const persist = (initial: Fields, area: () => Storage, key: string, version: number, migrate?: (old: unknown, version: number) => unknown): Shared => {
  const shared = store({ ...initial });
  const [values, readers] = shared.$;
  let text: string | null | undefined;
  const save = (value?: unknown): void => {
    try {
      // biome-ignore lint/suspicious/noAssignInExpressions: the helper has a byte ceiling
      area().setItem(key, (text = JSON.stringify([version, value || values])));
    } catch {}
  };
  const load = (): void => {
    let kept: unknown;
    try {
      // biome-ignore lint/suspicious/noAssignInExpressions: the helper has a byte ceiling
      if (text === (text = area().getItem(key))) return;
      const [from, old] = JSON.parse(text as string);
      if (from === version) kept = old;
      // biome-ignore lint/suspicious/noAssignInExpressions: the helper has a byte ceiling
      else if (from < version) save((kept = (migrate as NonNullable<typeof migrate>)(old, from)));
    } catch {}
    for (const name in values) values[name] = { ...initial, ...(kept as Fields) }[name];
    for (const reader of readers) if (reader !== save) reader();
  };
  load();
  readers.add(save);
  ["storage", "pageshow"].map((event) => addEventListener(event, load));
  return shared;
};

export const reflect = (shared: Shared, attributes: Readonly<Record<string, string>>): Shared => {
  const write = (): void => {
    for (const field in attributes) {
      const name = attributes[field] as string;
      const value = shared[field] ?? false;
      if (value === false) document.documentElement.removeAttribute(name);
      else document.documentElement.setAttribute(name, value === true ? "" : String(value));
    }
  };
  write();
  shared.$[1].add(write);
  return shared;
};
