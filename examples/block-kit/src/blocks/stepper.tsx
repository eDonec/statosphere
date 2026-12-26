export function Stepper({ label, start = 0, max }: { label: string; start?: number; max: number }) {
  let value = $state(start);
  return (
    <div role="group" aria-label={label}>
      <button disabled={value === 0} onClick={() => value--}>
        Less
      </button>
      <output>{value}</output>
      <button disabled={value === max} onClick={() => value++}>
        More
      </button>
    </div>
  );
}
