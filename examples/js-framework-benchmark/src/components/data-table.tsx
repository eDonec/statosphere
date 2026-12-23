import { table } from "../stores/table";
import { TableRow } from "./table-row";

export function DataTable() {
  return (
    <table class="table table-hover table-striped test-data">
      <tbody>
        {table.rows.map((row) => (
          <TableRow key={row.id} row={row} selected={table.selected === row.id} />
        ))}
      </tbody>
    </table>
  );
}
