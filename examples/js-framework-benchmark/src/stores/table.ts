import { makeRows, type Row, swapRows, updateRows } from "../lib/rows";

export const table = $store({ rows: [] as Row[], selected: null as number | null });

export type Action = "run" | "runlots" | "add" | "update" | "clear" | "swaprows";

const next: Readonly<Record<Action, (rows: readonly Row[]) => Row[]>> = {
  run: () => makeRows(1000),
  runlots: () => makeRows(10000),
  add: (rows) => [...rows, ...makeRows(1000)],
  update: updateRows,
  clear: () => [],
  swaprows: swapRows,
};

export function perform(action: Action): void {
  table.rows = next[action](table.rows);
}

export function selectRow(id: number): void {
  table.selected = id;
}

export function removeRow(id: number): void {
  table.rows = table.rows.filter((row) => row.id !== id);
}
