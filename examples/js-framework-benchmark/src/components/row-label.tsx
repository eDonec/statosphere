import type { Row } from "../lib/rows";
import { selectRow } from "../stores/table";

export function RowLabel({ row }: { row: Row }) {
  return <a onClick={() => selectRow(row.id)}>{row.label}</a>;
}
