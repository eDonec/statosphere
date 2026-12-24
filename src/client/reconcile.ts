type Row = HTMLElement;
type Fill<T> = (item: T, index: number, now: number) => void;

interface Kept<T> {
  row: Row;
  id: unknown;
  fill: Fill<T>;
  at: number;
  item?: T;
  pass?: object;
}

export const text = (el: Element, value: string): void => {
  const node = el.firstChild;
  if (node?.nodeType === 3 && !node.nextSibling) (node as Text).data = value ?? "";
  else el.textContent = value;
};

export const reconcile = <T>(
  template: HTMLTemplateElement,
  items: () => readonly T[],
  key: (item: T, index: number) => unknown,
  make: (row: Row, id: unknown) => Fill<T>,
): ((now?: number) => void) => {
  const hold = (row: Row, id: unknown): Kept<T> => ({ row, id, fill: make(row, id), at: -1 });
  let kept: Kept<T>[] | undefined;
  let whole = false;
  return (now = -1) => {
    if (!kept) {
      kept = [];
      // biome-ignore lint/suspicious/noAssignInExpressions: the shortest form, in a helper that every page with a client list ships
      for (let row: Row = template; (row = row.previousElementSibling as Row)?.dataset.k != null; ) kept.unshift(hold(row, row.dataset.k));
    }
    const some = whole && now >= 0;
    whole = false;
    if (some) {
      kept.forEach(({ fill, item }, index) => {
        fill(item as T, index, now);
      });
      whole = true;
      return;
    }
    const old = kept;
    const pass = {};
    let from = 0;
    let left = old.length;
    let moved = false;
    let places: Map<string, number> | undefined;
    const rows = items().map((item, index) => {
      const id = key(item, index);
      let at: number | undefined = from;
      if (left && (!old[at] || (old[at] as Kept<T>).id !== id)) {
        if (!places) {
          places = new Map();
          let place = 0;
          for (const { id } of old) places.set(`${id}`, place++);
        }
        at = places.get(`${id}`);
      }
      let one = old[at as number];
      if (one && one.pass !== pass) {
        left -= 1;
        moved ||= (at as number) < from;
        one.at = at as number;
        one.id = id;
        from = (at as number) + 1;
      } else one = hold((template.content.firstChild as Row).cloneNode(true) as Row, id);
      one.pass = pass;
      one.item = item;
      one.fill(item, index, -1);
      return one;
    });
    kept = rows;
    const parent = template.parentNode as ParentNode;
    if (left && !from && parent.childNodes.length === old.length + 1) parent.replaceChildren(template);
    else for (const { row, pass: last } of old) if (last !== pass) row.remove();
    if (moved) {
      const active = document.activeElement;
      const focus = parent.contains(active) ? rows.findIndex(({ row }) => row.contains(active)) : -1;
      const middle = rows[focus]?.at as number;
      const ends: number[] = [];
      const before: number[] = [];
      rows.forEach(({ at }, index) => {
        if (at < 0 || at < middle !== index < focus) return;
        let low = 0;
        for (let high = ends.length; low < high; ) {
          const half = (low + high) >> 1;
          if ((rows[ends[half] as number] as Kept<T>).at < at) low = half + 1;
          else high = half;
        }
        before[index] = ends[low - 1] as number;
        ends[low] = index;
      });
      let stays = ends.at(-1);
      for (let index = rows.length; index--; ) {
        if (index === stays) stays = before[index];
        else (rows[index] as Kept<T>).at = -1;
      }
    }
    let next = 0;
    rows.forEach(({ row, at }, index) => {
      if (at >= 0) return;
      while (next < index || (rows[next]?.at as number) < 0) next += 1;
      (rows[next]?.row || template).before(row);
    });
    whole = true;
  };
};
