type Row = HTMLElement;
type Fill<T> = (item: T, index: number, now: number) => void;

interface Kept<T> {
  row: Row;
  id: unknown;
  fill: Fill<T>;
  item: T | Element;
  at: number;
  pass: unknown;
}

export const text = (el: Element, value: string): void => {
  const node = el.firstChild;
  if (node?.nodeType === 3 && !node.nextSibling) (node as Text).data = value ?? "";
  else el.textContent = value;
};

// A key that is the text of a number is that number, so that keys compare as strings and few strings are made.
// biome-ignore lint/suspicious/noAssignInExpressions: the shortest form, as below
const plain = (id: unknown): unknown => (typeof id === "number" ? id : `${+(id = `${id}`)}` === id ? +id : id);

export const reconcile = <T>(
  template: HTMLTemplateElement,
  items: () => readonly T[],
  key: (item: T, index: number) => unknown,
  make: (row: Row, id: unknown) => Fill<T>,
  still?: number,
): ((rest?: number, given?: number) => void) => {
  const hold = (row: Row, id: unknown): Kept<T> => ({ row, id, fill: make(row, id), item: template, at: -1, pass: 0 });
  let kept: Kept<T>[] | undefined;
  let whole = false;
  return (rest = -1, given = 1) => {
    if (!kept) {
      kept = [];
      // biome-ignore lint/suspicious/noAssignInExpressions: the shortest form, in a helper that every page with a client list ships
      for (let row: Row = template; (row = row.previousElementSibling as Row)?.dataset.k != null; ) kept.unshift(hold(row, row.dataset.k));
    }
    const old = kept;
    if (!whole) rest = given = -1;
    whole = false;
    const next = given ? items() : old.map(({ item }) => item as T);
    const size = next.length;
    const rows: Kept<T>[] = [];
    const pass = {};
    const parent = template.parentNode as HTMLElement;
    let last = (old[0]?.row || template).previousSibling;
    let left = old.length;
    let from = 0;
    let moved = false;
    let places: Map<unknown, number> | undefined;
    for (let index = 0; index < size; index += 1) {
      const item = next[index] as T;
      let at = from;
      let one: Kept<T> | undefined = old[at];
      let now = rest;
      if (now < 0 || one?.item !== item || one.pass === pass) {
        const id = key(item, index);
        if (!one || one.id !== id) {
          if (!places && left) {
            places = new Map();
            for (let place = old.length; place--; ) places.set(plain((old[place] as Kept<T>).id), place);
          }
          at = places?.get(plain(id)) as number;
          one = old[at];
        }
        if (!one || one.pass === pass) {
          one = hold((template.content.firstChild as Row).cloneNode(true) as Row, id);
          at = -1;
        }
        if (one.item !== item) now = -1;
        one.id = id;
        one.item = item;
      }
      if (at >= 0) {
        left -= 1;
        moved ||= at < from;
        from = at + 1;
      }
      one.at = at;
      one.pass = pass;
      if (now) one.fill(item, index, now);
      rows[index] = one;
    }
    kept = rows;
    if (left === old.length && parent.childNodes.length === left + 1) {
      if (left) parent.replaceChildren(template);
      if (size && !still) (parent.parentNode as { moveBefore?: Node["insertBefore"] } | null)?.moveBefore?.(parent, parent.nextSibling);
    } else if (left) for (const one of old) if (one.pass !== pass) one.row.remove();
    if (moved) {
      const active = document.activeElement;
      const focus = parent.contains(active) ? rows.findIndex(({ row }) => row.contains(active)) : -1;
      const middle = rows[focus]?.at as number;
      const ends: number[] = [];
      const before: number[] = [];
      rows.forEach(({ at }, index) => {
        if (at < 0 || at < middle !== index < focus) return;
        const below = (end: number): boolean => (rows[ends[end] as number]?.at as number) < at;
        let high = ends.length;
        let low = below(high - 1) ? high : 0;
        while (low < high) {
          const half = (low + high) >> 1;
          if (below(half)) low = half + 1;
          else high = half;
        }
        before[index] = ends[low - 1] as number;
        ends[low] = index;
      });
      for (let stays = ends.at(-1); stays != null; stays = before[stays]) (rows[stays] as Kept<T>).at = -2;
    }
    if (moved || size > old.length - left)
      for (const { row, at } of rows) {
        if (at > -2 && (moved || at < 0)) parent.insertBefore(row, last ? last.nextSibling : parent.firstChild);
        last = row;
      }
    whole = true;
  };
};
