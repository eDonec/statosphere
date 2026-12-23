import { table } from "../stores/table";
import { RemoveButton } from "./remove-button";
import { RowLabel } from "./row-label";

export function DataTable() {
  return (
    <table class="table table-hover table-striped test-data">
      <tbody>
        {table.rows.map((row) => (
          <tr key={row.id} class={table.selected === row.id ? "danger" : ""}>
            <td class="col-md-1">{row.id}</td>
            <td class="col-md-4"><RowLabel row={row} /></td>
            <td class="col-md-1"><RemoveButton id={row.id} /></td>
            <td class="col-md-6"></td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
