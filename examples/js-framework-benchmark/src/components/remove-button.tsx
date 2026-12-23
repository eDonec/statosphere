import { removeRow } from "../stores/table";

export function RemoveButton({ id }: { id: number }) {
  return (
    <a onClick={() => removeRow(id)}>
      <span class="glyphicon glyphicon-remove" aria-hidden="true"></span>
    </a>
  );
}
