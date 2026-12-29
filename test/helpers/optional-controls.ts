export const fields = `import type { Children, JSX } from "statosphere";

type Input = JSX.IntrinsicElements["input"];

export function Field({ value, ...props }: { value?: string } & Omit<Input, "value">) {
  return <input {...props} value={value} />;
}

export function Spread(props: Input) {
  return <input data-slot="input" {...props} />;
}

export function Area({ class: name, ...props }: JSX.IntrinsicElements["textarea"]) {
  return <textarea {...props} class={name} />;
}

export function NativeSelect({ children, ...props }: { children?: Children } & Omit<JSX.IntrinsicElements["select"], "children">) {
  return <div class="wrap"><select {...props}>{children}</select></div>;
}

export function Choice({ value, busy, children }: { value?: string; busy?: boolean; children?: Children }) {
  return <select class="choice" value={value} disabled={busy}>{children}</select>;
}

export function Check({ checked, label, disabled }: { checked?: boolean; label: string; disabled?: boolean }) {
  return <label>{label}<input type="checkbox" checked={checked} disabled={disabled} /></label>;
}

export function Amount({ value, disabled }: { value?: number; disabled?: boolean }) {
  return <input class="amount" type="number" value={value} disabled={disabled} />;
}

export function Group({ value, busy }: { value?: string; busy?: boolean }) {
  return <p class="group"><Field value={value} disabled={busy} aria-label="Grouped" /></p>;
}
`;

export const form = `import { Amount, Area, Check, Choice, Field, Group, NativeSelect, Spread } from "./fields.tsx";

export function Form() {
  let text = $state("");
  let pick = $state("b");
  let amount = $state(1);
  let on = $state(false);
  let busy = $state(false);
  let rows = $state([{ id: 1, text: "one" }]);
  const options = <><option value="a">A</option><option value="b">B</option><option value="c">C</option></>;
  return (
    <form>
      <button type="button" class="busy" onClick={() => (busy = !busy)}>Busy</button>
      <button type="button" class="set" onClick={() => { text = "set"; pick = "c"; amount = 5; on = true; }}>Set</button>
      <button type="button" class="more" onClick={() => (rows = [...rows, { id: rows.length + 1, text: "new" }])}>More</button>
      <output>{text}</output>
      <div class="given">
        <Field value={text} aria-label="Field" onInput={(event) => (text = event.currentTarget.value)} />
        <Spread value={text} />
        <Area value={text} />
        <NativeSelect value={pick}><option value="a">A</option><option value="b">B</option><option value="c">C</option></NativeSelect>
        <Choice value={pick}><option value="a">A</option><option value="b">B</option><option value="c">C</option></Choice>
        <Check label="Given" checked={on} />
        <Amount value={amount} />
        <Group value={text} />
      </div>
      <div class="free">
        <Field disabled={busy} aria-label="Free field" />
        <Spread disabled={busy} />
        <Area disabled={busy}>kept text</Area>
        <NativeSelect disabled={busy}><option value="a">A</option><option value="b" selected>B</option><option value="c">C</option></NativeSelect>
        <Choice busy={busy}><option value="a">A</option><option value="b" selected>B</option><option value="c">C</option></Choice>
        <Check label="Free" disabled={busy} />
        <Amount disabled={busy} />
        <Group busy={busy} />
      </div>
      <ul>{rows.map((row) => <li key={row.id}><Field value={row.text} /><Amount disabled={busy} /></li>)}</ul>
    </form>
  );
}
`.replace(/ {2}const options.*\n/, "");
