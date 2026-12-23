import type { Row } from "../lib/rows";
import { removeRow, selectRow } from "../stores/table";

export function TableRow({ row, selected }: { row: Row; selected: boolean }) {
  return (
    <tr class={selected ? "danger" : ""}>
      <td class="col-md-1">{row.id}</td>
      <td class="col-md-4">
        <a onClick={() => selectRow(row.id)}>{row.label}</a>
      </td>
      <td class="col-md-1">
        <a onClick={() => removeRow(row.id)}>
          <span class="glyphicon glyphicon-remove" aria-hidden="true"></span>
        </a>
      </td>
      <td class="col-md-6"></td>
    </tr>
  );
}
