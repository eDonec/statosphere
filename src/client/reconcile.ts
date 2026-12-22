type Row = HTMLElement;

const before = "previousElementSibling";

export const reconcile = <T>(
  template: HTMLTemplateElement,
  items: readonly T[],
  key: (item: T, index: number) => unknown,
  fill: (row: Row, item: T, index: number) => void,
): void => {
  const old = new Map<string, Row>();
  // biome-ignore lint/suspicious/noAssignInExpressions: the helper has a byte ceiling, and this is its shortest form
  for (let next: Element = template, row: Row | null, id: string | undefined; (row = next[before] as Row | null) && (id = row.dataset.k) != null; ) {
    if (old.has(id)) row.remove();
    else {
      old.set(id, row);
      next = row;
    }
  }
  const rows = items.map((item, index) => {
    const id = `${key(item, index)}`;
    const row = old.get(id) || ((template.content.firstChild as Row).cloneNode(true) as Row);
    old.delete(id);
    row.dataset.k = id;
    fill(row, item, index);
    return row;
  });
  old.forEach((row) => {
    row.remove();
  });
  rows.reduceRight<Element>((next, row) => {
    for (let found = next[before]; found !== row; found = next[before]) {
      if (row.contains(document.activeElement)) row.before(found as Element);
      else next.before(row);
    }
    return row;
  }, template);
};
