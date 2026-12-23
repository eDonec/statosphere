import { ActionButton } from "./action-button";

export function Jumbotron({ title }: { title: string }) {
  return (
    <div class="jumbotron">
      <div class="row">
        <div class="col-md-6">
          <h1>{title}</h1>
        </div>
        <div class="col-md-6">
          <div class="row">
            <ActionButton action="run" label="Create 1,000 rows" />
            <ActionButton action="runlots" label="Create 10,000 rows" />
            <ActionButton action="add" label="Append 1,000 rows" />
            <ActionButton action="update" label="Update every 10th row" />
            <ActionButton action="clear" label="Clear" />
            <ActionButton action="swaprows" label="Swap Rows" />
          </div>
        </div>
      </div>
    </div>
  );
}
