import type { JSX } from "statosphere";

export function Field({ value, ...props }: { value?: string } & Omit<JSX.IntrinsicElements["input"], "value">) {
  return <input {...props} value={value} />;
}

export function Notes(props: JSX.IntrinsicElements["textarea"]) {
  return <textarea {...props} />;
}

export function Choice({ children, ...props }: JSX.IntrinsicElements["select"]) {
  return (
    <p>
      <select {...props}>{children}</select>
    </p>
  );
}

export function Limit({ value, on, disabled }: { value?: number; on?: boolean; disabled?: boolean }) {
  return (
    <p>
      <input type="checkbox" checked={on} disabled={disabled} />
      <input type="number" value={value} disabled={disabled} />
    </p>
  );
}

export default function Form() {
  let text = $state("");
  let level = $state(1);
  let busy = $state(false);
  return (
    <form>
      <Field value={text} onInput={(event) => (text = event.currentTarget.value)} />
      <Field disabled={busy} />
      <Notes value={text} />
      <Notes disabled={busy}>Kept</Notes>
      <Choice value={text}>
        <option value="">None</option>
        <option>a</option>
      </Choice>
      <Choice disabled={busy}>
        <option>a</option>
        <option selected>b</option>
      </Choice>
      <Limit value={level} on={level > 1} />
      <Limit disabled={busy} />
      <button type="button" onClick={() => { busy = !busy; level++; }}>
        Busy
      </button>
    </form>
  );
}
