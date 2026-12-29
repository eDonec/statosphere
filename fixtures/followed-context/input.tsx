import type { Children } from "statosphere";

export const Bar = $context<{ value: number; max: number }>({ value: 0, max: 100 });
export const Share = $context<{ percent: number }>({ percent: 0 });

export function Progress({ value, max = 100, children }: { value: number; max?: number; children: Children }) {
  return (
    <div role="progressbar" aria-valuenow={value}>
      <Bar.Provider value={{ value, max }}>{children}</Bar.Provider>
    </div>
  );
}

export function Percent({ children }: { children: Children }) {
  const bar = $use(Bar);
  return (
    <p>
      <Share.Provider value={{ percent: (bar.value / bar.max) * 100 }}>{children}</Share.Provider>
    </p>
  );
}

export function Value() {
  const share = $use(Share);
  return <span>{share.percent}</span>;
}

export function Log() {
  const bar = $use(Bar);
  return (
    <button type="button" onClick={() => console.log(bar.value)}>
      Log
    </button>
  );
}

export function Demo() {
  let value = $state(13);
  return (
    <section>
      <Progress value={value}>
        <Percent>
          <Value />
        </Percent>
        <Log />
      </Progress>
      <button type="button" onClick={() => (value = 66)}>
        Set
      </button>
    </section>
  );
}

export default function Page() {
  return (
    <main>
      <Demo />
      <Progress value={50}>
        <Percent>
          <Value />
        </Percent>
        <Log />
      </Progress>
      <Value />
    </main>
  );
}
