import { type Action, perform } from "../stores/table";

export function ActionButton({ action, label }: { action: Action; label: string }) {
  return (
    <div class="col-sm-6 smallpad">
      <button type="button" class="btn btn-primary btn-block" id={action} onClick={() => perform(action)}>{label}</button>
    </div>
  );
}
