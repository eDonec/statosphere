# State

State, derived values, conditions, form controls and props that follow state.

## State and derived values

- `let x = $state(first)` at the top level of a component, one name, at most 31 in a component.
- Assign to change it: `=`, `+=`, `++`. Only in handlers, effects, `$client` and functions these call.
- Replace, never mutate: `rows = [...rows, row]`, `user = { ...user, name }`, `rows = rows.filter(…)`. `push`, `sort`, `splice` and `user.name = …` are `SS1102`.
- `const y = $derived(expression)` for a value made from state. It takes an expression, not a function. For several steps call a plain function: `$derived(total(rows, rate))`. When three or more bindings or the rows of a list read it, it is computed once for each change of what it reads, and kept: never change its value in place. Write `shown.toReversed()` or copy it, `[...shown]`.
- A `$state` made from a prop takes the first value only and does not follow the prop.

## What client code may read

- State, derived values, props, locals of the component, imports and browser globals.
- A prop or local that client code reads is written into the page as JSON. It must be a string, number, boolean, `null`, array or plain object, of any depth. A `Date`, `Map` or function is `SS1131`: pass a string or a number.
- For `film.title` only `title` is written. A value that is read whole, given to a function, or an array read by number (`films[index]`) is written with every field it has at run time, also those its type leaves out: `Omit<User, "password">` removes nothing. Never let a secret reach such a value; build an object of the fields you need.
- `$id()` gives an id that is unique in the page, for `for` and `aria-controls`. Write it in the body, not as the default of a parameter: `const id = given ?? $id();`. JSX with an `href`, a `src`, a spread or a `use` in it is written there too: `const link = given ?? <a href="/">Home</a>;`.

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

- Each side of a condition on state is one element, one component, another condition or `null`. A fragment or a text beside an element is not: wrap it in an element.
- Only the shown side is evaluated: `{error && <p>{error.message}</p>}` is safe.
- A side may be any component, live or not. It keeps its state while hidden. The first `load` starts when it is first shown.
- `hidden={…}` keeps the element in the page. Add `[hidden] { display: none !important; }` to the CSS. For a text that the browser's search should find, write `hidden={open ? false : "until-found"}` and leave it out of that rule: `[hidden]:not([hidden="until-found"])`.

## Classes, styles and text

- `class` takes a string, an array `["tab", active && "is-active"]` or an object `{ tab: true, "is-active": active }`. `undefined` or `false` leaves the attribute out.
- `style={{ "--progress": pct, width: `${pct}%` }}` with CSS names, or a string. `undefined` leaves the attribute out.
- `true` and `false` on `aria-*` are written as words.
- A text that follows state is a string or a number. To show a boolean write `{on ? "yes" : "no"}`.
- A text that follows state and touches other text, `<p>Clicked {n} times</p>`, is put in a `<span>` of its own. So is one beside a list, `{children}` or anything whose place the compiler cannot be sure of. A text that touches only elements, `<em>{n}<small>note</small></em>`, or nothing gets no `<span>`. To avoid it, write one template string: ``<p>{`Clicked ${n} times`}</p>``.
- Inside `<option>`, `<textarea>`, `<title>` and SVG, write one template string: ``<option>{`Size ${n}`}</option>``.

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
- A value the browser restores after a reload is read back into the state.

## Props that follow state

Pass state to a component like any value. The child reads it like state. Nothing is written for it.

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

- Such a prop is read-only (`SS1141`). To change it, the parent gives a handler: `npx statosphere guide events`.
- Read it by name. `const { value } = props` is refused in the body. Destructure in the parameter, read `props.value`, or pass `{...props}` and `{...rest}` on in JSX.
- A default for it is a literal.
- `children` may hold state of the component that writes it. The child cannot read `children` in client code.
