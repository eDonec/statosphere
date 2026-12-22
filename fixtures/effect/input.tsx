import { report } from "./report.ts";

export function Clock({ limit }: { limit: number }) {
  let n = $state(0);
  let status = $state("idle");
  let width = $state(0);
  const double = $derived(n * 2);
  const shown = () => `${double} of ${limit}`;
  const measure = (event: Event) => {
    width += Number(event.type.length);
  };
  const target = $ref<HTMLOutputElement>();

  $client(() => {
    addEventListener("measure", measure);
  });

  $effect(() => {
    const line = `run ${shown()}`;
    report(line);
    return () => report(`clean ${line}`);
  });

  $effect(() => {
    if (n > limit) n = limit;
  });

  $effect(() => report(status));

  return (
    <div class="clock">
      <output ref={target} class="n">{n}</output>
      <output class="status">{status}</output>
      <output class="width">{width}</output>
      <button onClick={() => (n += 1)}>Add</button>
      <button onClick={() => (n = 9)}>Nine</button>
      <button onClick={() => [1, 2].forEach((by) => { n += by; })}>Each</button>
      <button onClick={() => { n += 1; throw new Error(target.textContent ?? ""); }}>Throw</button>
      <button onClick={async () => { status = "busy"; await fetch("/late"); status = "done"; }}>Load</button>
      <button onClick={async () => { status = await Promise.resolve("got"); }}>Get</button>
      <button onClick={() => removeEventListener("measure", measure)}>Stop</button>
    </div>
  );
}

export function Focus() {
  let open = $state(false);
  let focused = $state(0);
  const field = $ref<HTMLInputElement>();

  $effect(() => {
    if (open) field.focus();
  });

  return (
    <div class="focus">
      <button onClick={() => (open = true)}>Open</button>
      <input ref={field} aria-label="Field" onFocus={() => (focused += 1)} />
      <output>{focused}</output>
    </div>
  );
}

export default function Page() {
  return (
    <main>
      <Clock limit={5} />
      <Focus />
    </main>
  );
}
