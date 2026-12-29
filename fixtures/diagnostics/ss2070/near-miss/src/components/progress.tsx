import type { Children } from "statosphere";

const Bar = $context<{ value: number }>({ value: 0 });

export function Progress({ value, children }: { value: number; children: Children }) {
  return (
    <div role="progressbar" aria-valuenow={value}>
      <Bar.Provider value={{ value }}>{children}</Bar.Provider>
    </div>
  );
}

export function ProgressValue({ children }: { children?: (value: number) => Children }) {
  const bar = $use(Bar);
  return <span>{children ? children(bar.value) : bar.value}</span>;
}
