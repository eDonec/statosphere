export function Badge({ count, label }: { count: number; label: string }) {
  return (
    <span class="badge" hidden={count === 0} aria-label={label}>
      {count}
    </span>
  );
}
