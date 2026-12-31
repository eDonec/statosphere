export type Readers = ReadonlyMap<string, readonly number[]>;

export function readersOf<Step>(steps: readonly Step[], readsOf: (step: Step) => Iterable<string>): Readers {
  const readers = new Map<string, number[]>();
  for (const [place, step] of steps.entries()) {
    for (const key of new Set(readsOf(step))) {
      const known = readers.get(key);
      if (known === undefined) readers.set(key, [place]);
      else known.push(place);
    }
  }
  return readers;
}

export function settle<Step>(steps: readonly Step[], readers: Readers, run: (step: Step, mark: (key: string) => void) => void): void {
  const isWaiting = new Uint8Array(steps.length).fill(1);
  let hasNews = true;
  const mark = (key: string): void => {
    for (const place of readers.get(key) ?? []) {
      isWaiting[place] = 1;
      hasNews = true;
    }
  };
  while (hasNews) {
    hasNews = false;
    for (let place = isWaiting.indexOf(1); place !== -1; place = isWaiting.indexOf(1, place + 1)) {
      isWaiting[place] = 0;
      run(steps[place] as Step, mark);
    }
  }
}

export function groupedBy<Key, Item>(items: Iterable<Item>, keyOf: (item: Item) => Key): Map<Key, Item[]> {
  const groups = new Map<Key, Item[]>();
  for (const item of items) {
    const key = keyOf(item);
    const group = groups.get(key);
    if (group === undefined) groups.set(key, [item]);
    else group.push(item);
  }
  return groups;
}

export class NamedValues<Value> extends Map<string, Value> {
  readonly #names = new Map<string, string[]>();
  constructor(entries: Iterable<readonly [string, Value]> = []) {
    super();
    for (const [key, value] of entries) this.set(key, value);
  }
  override set(key: string, value: Value): this {
    if (!this.has(key)) {
      const end = key.lastIndexOf("\n");
      const owner = key.slice(0, end);
      const names = this.#names.get(owner);
      if (names === undefined) this.#names.set(owner, [key.slice(end + 1)]);
      else names.push(key.slice(end + 1));
    }
    return super.set(key, value);
  }
  namesOf(owner: string): readonly string[] {
    return this.#names.get(owner)?.slice() ?? [];
  }
}
