# Concepts

This page explains how StatoSphere thinks. It helps you predict what a page will contain and what the compiler will accept. For the exact rules, see [Runes](reference/runes.md).

## Build time and browser time

A component is one function, but its code runs in two places.

- **Build time.** On your computer, once for each page. The whole component runs from top to bottom, and the result is HTML.
- **Browser time.** On the visitor's computer. Only the parts that react to something run there.

```tsx
export function Stock({ name, left }: { name: string; left: number }) {
  const label = name.toUpperCase();
  let ordered = $state(0);

  return (
    <section>
      <h2>{label}</h2>
      <p>{left - ordered} left</p>
      <button type="button" onClick={() => (ordered += 1)}>Order one</button>
    </section>
  );
}
```

At build time all of it runs, with `ordered` at `0`. The page holds the heading, the number and the button.

In the browser, the function does **not** run again. What the compiler sent there is: the value `ordered`, the handler of the button, and one statement that writes `left - ordered` into the paragraph. `label` and the heading are not there. No code in the browser knows them.

So there is no library that compares an old page with a new one. The compiler has read which part of the page uses which value, and has written the statement for it.

These run in the browser:

- event handlers, such as `onClick`,
- the functions given to `$client` and `$effect`, and the request of a `$resource`,
- expressions in the JSX and in `$derived` that read a value that can change,
- functions of the component that any of these call.

Everything else runs at build time only. An `async` component may read a file or a database, and none of it reaches the browser:

```tsx
export async function Products() {
  const products = await loadProducts();
  return <ul>{products.map((product) => <li>{product.name}</li>)}</ul>;
}

async function loadProducts(): Promise<{ name: string }[]> {
  return [{ name: "Lamp" }, { name: "Stool" }];
}
```

Data read at build time is as old as the build. Build again when it changes.

## Live and static

A component is **live** if it has something to do in the browser: state, a handler, `$client`, `$effect`, `$resource`, a store, a live context, or a prop that a parent changes. Otherwise it is **static**.

A static component is only HTML. You can use as many as you like, and they cost no script. Nobody marks a component as one or the other. The compiler finds out.

A live component must return one HTML element, such as a `<div>`. That element is its **root**, and the script finds it through an attribute. Each use of the component on a page is its own **instance** with its own state.

When a page opens, a small script starts each live component once. This is called **attaching**. It adds the listeners, and it does not rebuild the HTML, because the HTML already shows the first state. Then the root gets the attribute `data-enhanced`.

A live component can load later than the page, or only when it is needed. Write [`load`](reference/runes.md#load) where you use it.

## Captures

Sometimes browser code needs a value that only the build knew. In `Stock`, the paragraph shows `left - ordered`, and `left` is a prop. The build then writes `left` into the HTML, and the script reads it from there. That is a **capture**.

```html
<section data-c="fqmp" data-p="[7]">
```

Three things follow.

**Captures are public.** Anyone can read them in the page source. The compiler refuses a value that comes from an environment variable, unless its name starts with `PUBLIC_` ([SS1132](reference/diagnostics.md#ss1132)). It is a guard against accidents. It does not follow a secret that you pass on as a prop.

**Only what is read is captured.** If a handler reads `product.id`, the page holds the id and not the whole product.

**A capture must be plain data**: strings, numbers, booleans, `null`, and arrays and objects of these. A `Date`, a `Map`, a function or an element cannot be written into HTML and read back, so the compiler refuses it ([SS1131](reference/diagnostics.md#ss1131)). Turn it into a string or a number first.

The compiler decides from your TypeScript types. That is why `any` and `unknown` are refused here.

Constants and functions at the top of a file, outside every component, are not captures. If browser code uses one, its code is put into the script. A large table that a handler reads therefore ships whole.

## What ships

For each page the build writes:

- the HTML,
- links to the stylesheets of its layouts and of the components on it,
- for each kind of live component on it, one script file,
- one short script that starts them.

A page with no live component gets no script. A component that no page uses is not shipped.

## State is replaced

The page follows an assignment. It cannot see a change inside an array or an object:

```tsx
export function Names() {
  let names = $state<string[]>([]);
  return (
    <p>
      <button type="button" onClick={() => (names = [...names, "Ada"])}>Add</button> {names.length}
    </p>
  );
}
```

`names.push("Ada")` is refused, and the message shows the line to write ([SS1102](reference/diagnostics.md#ss1102)).

Several assignments in one handler give one update of the page, when the handler returns.

## Two kinds of list

A list that never changes is a plain `.map()` and has no rules. A list that changes in the browser is one of two kinds. You choose by where the array comes from.

**A projection** starts from an array the build knows. State only filters, sorts or cuts it:

```tsx
interface Person {
  id: number;
  name: string;
}

export function People({ people }: { people: Person[] }) {
  let query = $state("");
  const shown = $derived(people.filter((person) => person.name.includes(query)));
  return (
    <div>
      <input type="search" aria-label="Name" value={query} onInput={(event) => (query = event.currentTarget.value)} />
      <ul>
        {shown.map((person) => (
          <li key={person.id}>{person.name}</li>
        ))}
      </ul>
    </div>
  );
}
```

The build writes every row. The browser hides, shows and moves them, and creates none. Only the fields that the filter and the sort read are captured. All rows are in the HTML, also for search engines and without script.

**A client list** starts from an array that is itself state, or that comes from a request or a store:

```tsx
interface Task {
  id: number;
  text: string;
}

export function Tasks({ initial }: { initial: Task[] }) {
  let tasks = $state(initial);
  let text = $state("");

  function add() {
    tasks = [...tasks, { id: tasks.length + 1, text }];
    text = "";
  }

  return (
    <div>
      <input aria-label="New task" value={text} onInput={(event) => (text = event.currentTarget.value)} />
      <button type="button" onClick={add}>Add</button>
      <ul>
        {tasks.map((task) => (
          <li key={task.id}>{task.text}</li>
        ))}
      </ul>
    </div>
  );
}
```

The browser can meet rows the build never saw, so it gets a template and the code that fills it. Everything in the row has to be able to run in the browser, and the whole array is captured.

| | Projection | Client list |
| - | ---------- | ----------- |
| The array | known to the build | state, a response, a store |
| New rows in the browser | no | yes |
| What a row may hold | anything the build can render | what can run in the browser |
| Good for | hundreds of rows, a few thousand at most | data that changes or that is behind an API |

In both, each row needs a `key`: a string or number that is unique in the list.

## Shared state

Start with the simplest that works:

1. **Nothing.** The browser may already do it. An accordion with one open item is `<details name="faq">` and needs no script.
2. **A prop.** Pass state to a child as you pass any value: `<Badge count={count} />`. The child follows. Such a prop is called a live prop. It goes one way, from parent to child.
3. **A live context**, for components inside one another. The outer one owns the state, and those inside read and change it. See [`$context.live`](reference/runes.md#contextlive).
4. **A store**, for components with no parent in common, and for anything that must outlive the page. See [`$store`](reference/runes.md#store).

A handler cannot be passed to a child component ([SS1201](reference/diagnostics.md#ss1201)), because the two are separate scripts. Use a live context or a store.

Every link loads a new page, and state is gone with the old one. A store with `persist` keeps it in the browser's storage. The build cannot see that storage, so it renders the first value and the script corrects it. Choose a first value that looks right for everybody, such as a hidden badge.

There is also a context for the build alone, [`$context`](reference/runes.md#context). It passes values such as translated texts down the tree and leaves nothing in the browser.

## Without JavaScript

The HTML is complete before any script runs. If scripts are blocked or fail, visitors see the first state of every component and can read everything in it. What does not work is the controls. Hide those until their script has started. For a component whose root has the class `stock`:

```css
.stock:not([data-enhanced]) button {
  visibility: hidden;
}
```

- A component with `load="interact"` is the exception. Its script starts when the visitor touches it, so its controls must be visible. Hide them only under `@media (scripting: none)`.
- What you show with a condition on state, such as `{open && <p>…</p>}`, is not displayed without script while the condition is false. For text that everybody must be able to read, keep the element and bind `hidden`, or collapse it with CSS under `[data-enhanced]`.
- Rows that a projection hides at build have the `hidden` attribute. Show them while the root has no `data-enhanced`.
- `<details>`, `<dialog>`, `popover` and form validation work without your script.

`http://localhost:5173/any/page/?nojs` shows a page this way in development.

## Refuse, never guess

When the compiler cannot compile something well, it stops with an error, a place in your file and a way to fix it. It does not fall back to something slower or subtly different. Most errors have a code, and [Diagnostics](reference/diagnostics.md) has an entry for each. A form that is not supported has no code, and its message ends in "is not supported".

When you need something the compiler refuses, write that part by hand as a [behaviour](reference/runes.md#behaviours).

## Ask what ships

`stato explain` answers the question "what does this component send to the browser?". Take this file:

**`src/components/stepper.tsx`**

```tsx
export function Stepper({ max, label }: { max: number; label: string }) {
  let count = $state(0);

  return (
    <div class="stepper">
      <h2>{label}</h2>
      <button type="button" onClick={() => (count = Math.min(max, count + 1))}>Add</button>
      <output>{count}</output>
    </div>
  );
}
```

A page has to use the component. Then:

```sh
npx statosphere explain Stepper
```

```text
== component ==
file: src/components/stepper.tsx
name: Stepper
id: dceo
live

== markers ==
0 button handler
1 output binding

== captures ==
0 instance max

== server ==
import { $c, $h, $t, type RenderContext } from "statosphere/render";
const $file = "src/components/stepper.tsx";
export function Stepper({ max, label }: { max: number; label: string }, $ctx: RenderContext, $load?: string, $own?: string) {
  $ctx.used($file);
  let count = 0;

  return (
    $h("<div class=\"stepper\"", $own === "" ? "" : $c($ctx, "dceo", $file, [max], [221], $load), "><h2>", $t(label), "</h2><button type=\"button\"", $own === "" ? "" : " data-r=\"dceo0\"", ">Add</button><output", $own === "" ? "" : " data-r=\"dceo1\"", ">", $t(count), "</output></div>")
  );
}

== client ==
export function $Stepper($root) {
  const [max] = JSON.parse($root.dataset.p);
  let count = 0;
  const $e0 = $root.querySelector("[data-r=dceo0]");
  const $e1 = $root.querySelector("[data-r=dceo1]");
  const $flush = () => {
    $e1.textContent = count;
  };
  $e0.addEventListener("click", () => {
    (count = Math.min(max, count + 1));
    $flush();
  });
}
```

Read it like this:

- **component** says `live`, so this component has a script. A static component has no `client` part.
- **markers** are the elements the script looks up. Here there are two: the button for its handler, and the `<output>` for a value that changes. The heading is not listed, so it costs nothing.
- **captures** is what goes from the build to the browser: `max`, one value for each instance. `label` is not listed, because only the heading reads it. This is the part to check for data that should not be public.
- **server** is the code that writes the HTML. `count` is just `0` there and the handler is gone.
- **client** is the whole script, before its names are shortened.

If a capture surprises you, look for the browser code that reads it. If a component is live and should not be, look for the handler or the state in it.

The build report shows the same for each page, in numbers, and `?explain` shows it on the page in development.
