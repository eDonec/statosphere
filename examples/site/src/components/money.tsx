import { formatMoney } from "../money";

export function Money({ cents, note = "" }: { cents: number; note?: string }) {
  return (
    <span class="money" title={note}>
      <data value={String(cents)}>{formatMoney(cents)}</data>
    </span>
  );
}
