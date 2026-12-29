# State

State, derived values, conditions, form controls and props that follow state.

## State and derived values

- `let x = $state(first)` at the top level of a component, one name, at most 31 in a component.
- Assign to change it, `=`, `+=`, `++`, only in handlers, effects, `$client` and functions these call.
- Replace, never mutate: `rows = [...rows, row]`, `user = { ...user, name }`. `push`, `sort`, `splice` and `user.name = …` are `SS1102`.
- `const y = $derived(expression)` takes an expression, not a function: `$derived(total(rows, rate))`. Read by three bindings or by rows, it is computed once per change and kept, so never change its value in place: write `shown.toReversed()` or `[...shown]`.
- `$state<string>()` begins as `undefined`.
- A `$state` made from a prop takes its first value only.

## What client code may read

- State, derived values, props, locals of the component, imports and browser globals.
- A prop or local that client code reads is written into the page as JSON: a string, number, boolean, `null`, array or plain object, of any depth. An optional prop may be `undefined`. A `Date`, `Map` or function is `SS1131`: pass a string or a number.
- For `film.title` only `title` is written. A value read whole, given to a function, or an array read by number (`films[index]`) is written with every field it has at run time, also those that `Omit<User, "password">` leaves out. Keep secrets out: build an object of what you need.
- `$id()` gives an id unique in the page, for `for` and `aria-controls`. Write it in the body: `const id = given ?? $id();`. It is no default of a parameter, nor for a handler, an effect or a row of a list in state: make that row a component. Nor is JSX with an `href`, a `src`, a spread or a `use` such a default.

## Conditions

```tsx
export function Details({ text }: { text: string }) {
  let open = $state(false);
  let step = $state<"ask" | "sure" | "gone">("ask");
  const panel = $id();

  return (
    <div class={["details", open && "is-open"]}>
      <button type="button" aria-expanded={open} aria-controls={panel} onClick={() => (open = !open)}>
        {open ? "Hide" : "Show"}
      </button>
      <div id={panel} hidden={!open}>{text}</div>
      {step === "ask" ? (
        <button type="button" onClick={() => (step = "sure")}>Remove</button>
      ) : step === "sure" ? (
        <button type="button" onClick={() => (step = "gone")}>Really?</button>
      ) : (
        <p>Removed</p>
      )}
    </div>
  );
}
```

- Each side of a condition on state is one element, one component, another condition or `null`. Wrap a fragment, or a text beside an element, in an element.
- Only the shown side is evaluated, so `{error && <p>{error.message}</p>}` is safe.
- A side may be any component. It keeps its state while hidden. Its `load` starts when it is first shown.
- `hidden={…}` keeps the element. Add `[hidden] { display: none !important; }` to the CSS. For a text the browser's search should find, write `hidden={open ? false : "until-found"}` and use `[hidden]:not([hidden="until-found"])`.

## Classes, styles and text

- `class` takes a string, an array `["tab", active && "is-active"]` or an object `{ tab: true, "is-active": active }`.
- `style={{ "--progress": pct, width: `${pct}%` }}` with CSS names, or a string. `undefined` leaves a `class` or `style` out.
- `true` and `false` on `aria-*` are written as words.
- A text that follows state is a string or a number. For a boolean: `{on ? "yes" : "no"}`.
- A text that follows state and has anything beside it, `<p>Clicked {n} times</p>`, gets a `<span>` of its own. To avoid it, and always inside `<option>`, `<textarea>`, `<title>` and SVG, write one template string: ``<p>{`Clicked ${n} times`}</p>``.

## Forms

```tsx
export function Order() {
  let name = $state("");
  let amount = $state(1);
  let plan = $state("basic");
  let terms = $state(false);
  const ready = $derived(name.trim() !== "" && terms);

  return (
    <form onSubmit={(event) => event.preventDefault()}>
      <input aria-label="Name" value={name} onInput={(event) => (name = event.currentTarget.value)} />
      <input aria-label="Amount" type="number" value={amount} onInput={(event) => (amount = event.currentTarget.valueAsNumber || 0)} />
      <select aria-label="Plan" value={plan} onChange={(event) => (plan = event.currentTarget.value)}>
        <option value="basic">Basic</option>
        <option value="pro">Pro</option>
      </select>
      <label>
        <input type="checkbox" checked={terms} onChange={(event) => (terms = event.currentTarget.checked)} /> I agree
      </label>
      <button disabled={!ready}>Send</button>
      <output>{amount * (plan === "pro" ? 20 : 10)}</output>
    </form>
  );
}
```

- State bound to `value` is a string or a number, to `checked` a boolean (`SS1142`).
- A component may take an optional `value` or `checked` and give it to its control as it is, alone or in a spread. A use without one leaves the control to the visitor. State that becomes `undefined` does too, so the last text or tick stays; `""` or `false` empties it.
- Text typed before the script, or restored by the browser, is read into the state. For a prop or an expression, `onInput` or `onChange` runs once. In a row, give it its own `name`.

## Props that follow state

Pass state to a component like any value. The child reads it like state.

```tsx
function Meter({ value, label }: { value: number; label: string }) {
  const percent = $derived(`${Math.min(100, value * 10)}%`);
  return <div class="meter" style={{ "--fill": percent }} aria-label={label}>{percent}</div>;
}

export function Volume() {
  let level = $state(3);
  return (
    <div>
      <input aria-label="Volume" type="range" max="10" value={level} onInput={(event) => (level = event.currentTarget.valueAsNumber)} />
      <Meter value={level} label="Volume" />
    </div>
  );
}
```

- Such a prop is read-only (`SS1141`). To change it, give a handler too: `npx statosphere guide events`.
- Destructure it in the parameter, not in the body, read `props.value`, or pass `{...props}` and `{...rest}` on in JSX.
- A default for it is a literal.
- `children` may hold state of the parent. The child cannot read `children` in client code.
