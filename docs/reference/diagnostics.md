# Diagnostics

Every error and warning StatoSphere prints with an `SS` code, with an example that causes it. A code keeps its meaning from one version to the next.

This page is generated from the compiler's own messages and tests by `scripts/gen-diagnostics-doc.ts`. Do not edit it by hand.

## Compile errors

The compiler reports these for one file, in `stato build`, `stato check` and `stato dev`. Two of them, `SS1120` and `SS1320`, need the rendered page, so `stato check` does not report them.

### SS1001

A live component does not return exactly one host element on every path.

```tsx
export function Counter() {
  let count = $state(0);
  return (
    <>
      <output>{count}</output>
      <button onClick={() => (count += 1)}>+</button>
    </>
  );
}
```

```text
SS1001  example.tsx:4:5

  4 |     <>
    |     ^^
  `Counter` is a live component and must return one HTML element.
  The root element is where the instance lives: the compiler writes its id there and the script attaches to it.

  Fix:  Wrap what it returns in one element, for example `<div>…</div>`.
```

This is accepted:

```tsx
export function Pair() {
  return (
    <>
      <output>0</output>
      <button>+</button>
    </>
  );
}
```

### SS1002

Client code reads a value computed after `await` that cannot be captured: its static type has a `then` property.

```tsx
async function load(): Promise<string> {
  return "ready";
}

export async function Status() {
  const message = load();
  let text = $state("");
  return <button onClick={() => (text = String(message))}>{text}</button>;
}
```

```text
SS1002  example.tsx:8:48

  8 |   return <button onClick={() => (text = String(message))}>{text}</button>;
    |                                                ^^^^^^^
  Client code reads `message`, a promise.
  Only JSON values can be written into the page for the browser to read.

  Fix:  `await` it in the component body and read the result.
```

This is accepted:

```tsx
async function load(): Promise<string> {
  return "ready";
}

export async function Status() {
  const message = await load();
  let text = $state("");
  return <button onClick={() => (text = String(message))}>{text}</button>;
}
```

### SS1003

Client code reads `children` or a JSX-valued prop: a capture whose type holds `Html`.

```tsx
import type { Children } from "statosphere";

export function Note({ children }: { children: Children }) {
  let shown = $state("");
  return <button onClick={() => (shown = String(children))}>{shown}</button>;
}
```

```text
SS1003  example.tsx:5:49

  5 |   return <button onClick={() => (shown = String(children))}>{shown}</button>;
    |                                                 ^^^^^^^^
  Client code reads `children`, which holds rendered JSX.
  JSX passed to a component is rendered at build time and placed as HTML; the browser has no value to read.

  Fix:  Render `{children}` in the JSX and keep it out of handlers and bindings.
```

This is accepted:

```tsx
import type { Children } from "statosphere";

export function Note({ children }: { children: Children }) {
  let shown = $state("");
  return (
    <div>
      <button onClick={() => (shown = "seen")}>{shown}</button>
      {children}
    </div>
  );
}
```

### SS1010

React attribute name (`className`, `htmlFor`) on a host element; use the HTML name.

```tsx
export default function Page() {
  return <div className="card">Card</div>;
}
```

```text
SS1010  example.tsx:2:15

  2 |   return <div className="card">Card</div>;
    |               ^^^^^^^^^
  `className` is React's name for an attribute; HTML calls it `class`.
  StatoSphere writes attributes as HTML names them, so `className` would reach the page as an attribute no browser reads.

  Fix:  class="card"
```

This is accepted:

```tsx
function Card({ className }: { className: string }) {
  return <div class={className}>Card</div>;
}

export default function Page() {
  return (
    <main>
      <Card className="card" />
      <svg viewBox="0 0 10 10"></svg>
    </main>
  );
}
```

### SS1011

Children on a void element.

```tsx
export default function Page() {
  return <br>text</br>;
}
```

```text
SS1011  example.tsx:2:14

  2 |   return <br>text</br>;
    |              ^^^^
  `<br>` is a void element and cannot have children.
  HTML writes a void element with no closing tag, so a browser would place these children after it, not inside it.

  Fix:  Write `<br />` and move its children next to it.
```

This is accepted:

```tsx
export default function Page() {
  return (
    <div>
      <br />
      <p>text</p>
    </div>
  );
}
```

### SS1012

A reserved `data-*` attribute written by hand.

```tsx
export function Card() {
  return <div data-r="x">Card</div>;
}
```

```text
SS1012  example.tsx:2:15

  2 |   return <div data-r="x">Card</div>;
    |               ^^^^^^
  `data-r` is written by the compiler and cannot be written by hand.
  The compiler finds elements by it, and a second value would break the lookup.

  Fix:  Use another `data-*` name. The compiler keeps these for itself: data-c, data-p, data-l, data-x, data-o, data-r, data-i, data-v, data-k, data-d, data-t, data-h, data-enhanced.
```

This is accepted:

```tsx
function Box(props: { "data-r"?: string }) {
  return <p>{props["data-r"]}</p>;
}

export function Card() {
  return (
    <div data-role="x">
      <Box data-r="x" />
    </div>
  );
}
```

### SS1013

A tag held in a variable whose type is not a union of host element names, or whose members a rule treats differently.

```tsx
export default function Title({ as: Heading }: { as: string }) {
  return <Heading class="title">Hello</Heading>;
}
```

```text
SS1013  example.tsx:2:11

  2 |   return <Heading class="title">Hello</Heading>;
    |           ^^^^^^^
  The type of the tag `<Heading>` is `string`, which is neither a list of element names nor a component.
  The compiler writes an element and calls a component, so it must know which one the tag is, and every name it can hold.

  Fix:  Give `Heading` a type that lists the element names it can hold, such as `"h1" | "h2"`, or the type of one component.
```

This is accepted:

```tsx
export default function Title({ as: Heading }: { as: "h1" | "h2" }) {
  return <Heading class="title">Hello</Heading>;
}
```

### SS1030

A binding inside `<Head>`.

```tsx
import { Head } from "statosphere";

export function Counter() {
  let count = $state(0);
  return (
    <div>
      <Head>
        <title>{count}</title>
      </Head>
      <button onClick={() => (count += 1)}>+</button>
    </div>
  );
}
```

```text
SS1030  example.tsx:8:16

  8 |         <title>{count}</title>
    |                ^^^^^^^
  `<Head>` content reads state `count`.
  The head is written once at build time and no script updates it.

  Fix:  Use a build-time value here.
```

This is accepted:

```tsx
import { Head } from "statosphere";

export function Counter({ start }: { start: number }) {
  let count = $state(0);
  return (
    <div>
      <Head>
        <title>{start}</title>
      </Head>
      <button onClick={() => (count += 1)}>+</button>
    </div>
  );
}
```

### SS1031

`raw()` called from client code.

```tsx
import { raw } from "statosphere";

export function Note() {
  let shown = $state("");
  return <button onClick={() => (shown = String(raw("<b>hi</b>")))}>{shown}</button>;
}
```

```text
SS1031  example.tsx:5:49

  5 |   return <button onClick={() => (shown = String(raw("<b>hi</b>")))}>{shown}</button>;
    |                                                 ^^^^^^^^^^^^^^^^
  `raw()` is called from client code.
  `raw()` marks build-time HTML as trusted; the browser never sets HTML from a string.

  Fix:  Call `raw()` in the component body and render the result in the JSX.
```

This is accepted:

```tsx
import { raw } from "statosphere";

export function Note() {
  let shown = $state("");
  const bold = raw("<b>hi</b>");
  return (
    <div>
      {bold}
      <button onClick={() => (shown = "hi")}>{shown}</button>
    </div>
  );
}
```

### SS1100

`$state` not declared with `let`, or `$derived` not with `const`, at the top level of a component.

```tsx
let shared = $state(1);

function useCount() {
  let c = $state(2);
  return c + shared;
}

export function Counter() {
  const n = $state(0);
  if (Math.random() > 2) {
    let m = $state(1);
    m += useCount();
  }
  return <output>{n}</output>;
}
```

```text
SS1100  example.tsx:1:14

  1 | let shared = $state(1);
    |              ^^^^^^^^^
  `$state` must be declared with `let` at the top level of a component.
  The compiler turns the declaration into a variable of the script and has to find it in one place.

  Fix:  let shared = $state(1);
```

This is accepted:

```tsx
export function Counter() {
  let n = $state(0);
  return <output>{n}</output>;
}
```

### SS1101

State assigned in server code.

```tsx
export function Counter() {
  let count = $state(0);
  count = 1;
  return <button onClick={() => (count += 1)}>{count}</button>;
}
```

```text
SS1101  example.tsx:3:3

  3 |   count = 1;
    |   ^^^^^^^^^
  State `count` is assigned in code that runs at build time.
  The build runs this once; the assignment would never run in the browser.

  Fix:  Move the assignment into a handler, or set the initial value in `$state(…)`.
```

This is accepted:

```tsx
export function Counter() {
  let count = $state(0);
  return <button onClick={() => (count = 1)}>{count}</button>;
}
```

### SS1102

State, or the array of a projection, mutated in place.

```tsx
export function List() {
  let items = $state<string[]>([]);
  return <button onClick={() => items.push("x")}>Add</button>;
}
```

```text
SS1102  example.tsx:3:33

  3 |   return <button onClick={() => items.push("x")}>Add</button>;
    |                                 ^^^^^^^^^^^^^^^
  State `items` is changed in place by `push`.
  The page is updated when a state variable is assigned; a change inside its value is not seen.

  Fix:  items = [...items, "x"];
```

This is accepted:

```tsx
export function List() {
  let items = $state<string[]>([]);
  return <button onClick={() => (items = [...items, "x"])}>Add</button>;
}
```

### SS1103

More than 31 state variables in one component.

```tsx
export function Many() {
  let s0 = $state(0);
  let s1 = $state(0);
  let s2 = $state(0);
  let s3 = $state(0);
  let s4 = $state(0);
  let s5 = $state(0);
  let s6 = $state(0);
  let s7 = $state(0);
  let s8 = $state(0);
  let s9 = $state(0);
  let s10 = $state(0);
  let s11 = $state(0);
  let s12 = $state(0);
  let s13 = $state(0);
  let s14 = $state(0);
  let s15 = $state(0);
  let s16 = $state(0);
  let s17 = $state(0);
  let s18 = $state(0);
  let s19 = $state(0);
  let s20 = $state(0);
  let s21 = $state(0);
  let s22 = $state(0);
  let s23 = $state(0);
  let s24 = $state(0);
  let s25 = $state(0);
  let s26 = $state(0);
  let s27 = $state(0);
  let s28 = $state(0);
  let s29 = $state(0);
  let s30 = $state(0);
  let s31 = $state(0);
  return <button onClick={() => (s0 += 1)}>+</button>;
}
```

```text
SS1103  example.tsx:33:7

  33 |   let s31 = $state(0);
     |       ^^^^^^^^^^^^^^^
  `Many` declares 32 state variables; the limit is 31.
  Each state variable takes one bit of a 32-bit mask.

  Fix:  Group related values into one state object, or split the component.
```

This is accepted:

```tsx
export function Many() {
  let s0 = $state(0);
  let s1 = $state(0);
  let s2 = $state(0);
  let s3 = $state(0);
  let s4 = $state(0);
  let s5 = $state(0);
  let s6 = $state(0);
  let s7 = $state(0);
  let s8 = $state(0);
  let s9 = $state(0);
  let s10 = $state(0);
  let s11 = $state(0);
  let s12 = $state(0);
  let s13 = $state(0);
  let s14 = $state(0);
  let s15 = $state(0);
  let s16 = $state(0);
  let s17 = $state(0);
  let s18 = $state(0);
  let s19 = $state(0);
  let s20 = $state(0);
  let s21 = $state(0);
  let s22 = $state(0);
  let s23 = $state(0);
  let s24 = $state(0);
  let s25 = $state(0);
  let s26 = $state(0);
  let s27 = $state(0);
  let s28 = $state(0);
  let s29 = $state(0);
  let s30 = $state(0);
  return <button onClick={() => (s0 += 1)}>+</button>;
}
```

### SS1104

A top-level statement reads state or a derived constant.

```tsx
export function Counter() {
  let count = $state(0);
  if (count > 3) console.log("big");
  return <button onClick={() => (count += 1)}>+</button>;
}
```

```text
SS1104  example.tsx:3:3

  3 |   if (count > 3) console.log("big");
    |   ^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^
  This statement reads state `count` in the component body.
  The body runs once at build time, so the statement never runs again when `count` changes.

  Fix:  Put the logic in `$derived(…)` or in a handler.
```

This is accepted:

```tsx
export function Counter() {
  let count = $state(0);
  return (
    <button
      onClick={() => {
        if (count > 3) console.log("big");
        count += 1;
      }}
    >
      +
    </button>
  );
}
```

### SS1105

A plain top-level declaration reads state; use `$derived`.

```tsx
export function Counter() {
  let count = $state(0);
  const double = count * 2;
  return <button onClick={() => (count += 1)}>+{double}</button>;
}
```

```text
SS1105  example.tsx:3:9

  3 |   const double = count * 2;
    |         ^^^^^^^^^^^^^^^^^^
  `double` reads state `count` but is a plain declaration.
  It would be computed once at build time and never updated.

  Fix:  const double = $derived(count * 2);
```

This is accepted:

```tsx
export function Counter() {
  let count = $state(0);
  const double = $derived(count * 2);
  function log() {
    console.log(count);
  }
  return <button onClick={() => log()}>+</button>;
}
```

### SS1110

`$ref` used inside a loop or on more than one element; use `$ref.all`.

```tsx
export function Rows({ rows }: { rows: string[] }) {
  let n = $state(0);
  const item = $ref<HTMLLIElement>();
  return (
    <div>
      <ul>{rows.map((row) => <li ref={item}>{row}</li>)}</ul>
      <button onClick={() => { n += 1; console.log(item); }}>{n}</button>
    </div>
  );
}
```

```text
SS1110  example.tsx:6:34

  6 |       <ul>{rows.map((row) => <li ref={item}>{row}</li>)}</ul>
    |                                  ^^^^^^^^^^
  `item` is a `$ref` on an element inside a `.map()` callback.
  The loop renders the element any number of times, and a `$ref` names one element, so all but one would be lost.

  Fix:  const item = $ref.all();
```

This is accepted:

```tsx
export function Rows({ rows }: { rows: string[] }) {
  let n = $state(0);
  const item = $ref.all<HTMLLIElement>();
  return (
    <div>
      <ul>{rows.map((row) => <li ref={item}>{row}</li>)}</ul>
      <button onClick={() => { n += 1; console.log(item); }}>{n}</button>
    </div>
  );
}
```

### SS1111

A ref read in server code.

```tsx
export function Box() {
  let n = $state(0);
  const box = $ref<HTMLDivElement>();
  return (
    <div ref={box}>
      <button onClick={() => (n += 1)}>Add</button>
      <output>{n + box.clientWidth}</output>
    </div>
  );
}
```

```text
SS1111  example.tsx:7:20

  7 |       <output>{n + box.clientWidth}</output>
    |                    ^^^
  This code reads the ref `box`, and the build evaluates it.
  A ref is an element of the page in the browser; at build time there is only HTML text, so `box` has no value.

  Fix:  Read `box` in an event handler, `$effect` or `$client`, or in a function only they call.
```

This is accepted:

```tsx
export function Box() {
  let n = $state(0);
  const box = $ref<HTMLDivElement>();
  return (
    <div ref={box}>
      <button onClick={() => (n += box.clientWidth)}>Add</button>
      <output>{n}</output>
    </div>
  );
}
```

### SS1112

A ref that is placed on no element.

```tsx
export function Box() {
  const box = $ref<HTMLDivElement>();
  $client(() => {
    box.focus();
  });
  return <div tabindex="-1">Box</div>;
}
```

```text
SS1112  example.tsx:2:9

  2 |   const box = $ref<HTMLDivElement>();
    |         ^^^
  The ref `box` is placed on no element.
  Nothing in the page would match it, so `box` would have no value in the browser.

  Fix:  Add `ref={box}` to an element of this component, or remove `box`.
```

This is accepted:

```tsx
export function Box() {
  const box = $ref<HTMLDivElement>();
  $client(() => {
    box.focus();
  });
  return <div ref={box} tabindex="-1">Box</div>;
}
```

### SS1120

A conditional branch is not a single host element.

```tsx
import { Hint } from "./hint.tsx";

export function Panel() {
  let open = $state(false);
  return (
    <section>
      <button onClick={() => (open = !open)}>Help</button>
      {open && <Hint />}
    </section>
  );
}
```

```text
SS1120  src/components/panel.tsx:8:16

  8 |       {open && <Hint />}
    |                ^^^^^^^^
  `<Hint>` is a branch of a condition on state, and its output is not exactly one element: found 2 elements.
  The browser moves a branch in and out of the page as one element, so the rest would be left behind.

  Fix:  <div><Hint /></div>
```

### SS1130

A computed key on a capture whose type is not a finite union of string literals.

```tsx
export function Greeting({ labels }: { labels: Record<string, string> }) {
  let lang = $state<string>("en");
  return <button onClick={() => (lang = "fr")}>{labels[lang]}</button>;
}
```

```text
SS1130  example.tsx:3:56

  3 |   return <button onClick={() => (lang = "fr")}>{labels[lang]}</button>;
    |                                                        ^^^^
  The key `lang` has the type `string`, so the compiler cannot tell which fields client code reads.
  Only the fields that are read are written into the page, and a finite union of string literals names them.

  Fix:  Give `lang` a union type, such as `"name" | "team"`.
```

This is accepted:

```tsx
export function Greeting({ labels }: { labels: Record<string, string> }) {
  let lang = $state<"en" | "fr">("en");
  return <button onClick={() => (lang = "fr")}>{labels[lang]}</button>;
}
```

### SS1131

A capture whose type is not JSON-serialisable.

```tsx
export function Stamp({ when, extra }: { when: Date; extra: any }) {
  let shown = $state("");
  return <button onClick={() => (shown = String(when) + String(extra))}>{shown}</button>;
}
```

```text
SS1131  example.tsx:3:49

  3 |   return <button onClick={() => (shown = String(when) + String(extra))}>{shown}</button>;
    |                                                 ^^^^
  Client code reads `when`, whose type `Date` cannot be written into the page as JSON.
  Captured values are serialised into the HTML and parsed back in the browser.

  Fix:  Read a string, number, boolean, array or plain object; convert other values in the component body first.
```

This is accepted:

```tsx
export function Stamp({ names }: { names: string[] }) {
  let shown = $state("");
  return <button onClick={() => (shown = names.join(", "))}>{shown}</button>;
}
```

### SS1132

A capture derived from a non-`PUBLIC_` environment variable.

```tsx
export function Config() {
  const key = process.env.API_KEY ?? "";
  let shown = $state("");
  return <button onClick={() => (shown = key)}>{shown}</button>;
}
```

```text
SS1132  example.tsx:4:42

  4 |   return <button onClick={() => (shown = key)}>{shown}</button>;
    |                                          ^^^
  Client code reads `key`, which comes from `process.env.API_KEY`.
  Captured values are in the page source for every visitor.

  Fix:  Rename the variable to `PUBLIC_API_KEY` if it is safe to publish; otherwise keep it out of client code.
```

This is accepted:

```tsx
export function Config() {
  const url = process.env.PUBLIC_API_URL ?? "";
  let shown = $state("");
  return <button onClick={() => (shown = url)}>{shown}</button>;
}
```

### SS1133

Client code assigns to a build-time value.

```tsx
export function Counter({ start }: { start: number }) {
  return <button onClick={() => (start += 1)}>+</button>;
}
```

```text
SS1133  example.tsx:2:34

  2 |   return <button onClick={() => (start += 1)}>+</button>;
    |                                  ^^^^^
  Client code assigns to `start`, a build-time value.
  The browser holds a copy read from the page; assigning to it updates nothing.

  Fix:  let startState = $state(start);
```

This is accepted:

```tsx
export function Counter({ start }: { start: number }) {
  let count = $state(start);
  return <button onClick={() => (count += 1)}>{count}</button>;
}
```

### SS1134

Client code reaches `process`, a Node module or a module-scope value only the build can compute.

```tsx
import { readFileSync } from "node:fs";

const data = await Promise.resolve("loaded");

export function Reader() {
  let text = $state("");
  return (
    <div>
      <button onClick={() => (text = readFileSync("a.txt", "utf8"))}>read</button>
      <button onClick={() => (text = data)}>data</button>
      <output>{text}</output>
    </div>
  );
}
```

```text
SS1134  example.tsx:9:38

  9 |       <button onClick={() => (text = readFileSync("a.txt", "utf8"))}>read</button>
    |                                      ^^^^^^^^^^^^
  Client code reaches `readFileSync` from `node:fs`, which exists only at build time.
  This code is bundled for the browser, where Node modules and `process` do not exist.

  Fix:  Read the value into a local in the component body; it is then captured into the page.
```

This is accepted:

```tsx
import { readFileSync } from "node:fs";

export function Reader() {
  const file = readFileSync("a.txt", "utf8");
  let text = $state("");
  return (
    <div>
      <button onClick={() => (text = file)}>read</button>
      <output>{text}</output>
    </div>
  );
}
```

### SS1141

A live prop assigned in the component that receives it.

```tsx
export function Badge({ count }: { count: number }) {
  return (
    <button onClick={() => (count = 0)}>
      <span>{count}</span>
    </button>
  );
}

export function Box() {
  let count = $state(0);
  return (
    <div>
      <button onClick={() => count++}>Add</button>
      <Badge count={count} />
    </div>
  );
}
```

```text
SS1141  example.tsx:3:29

  3 |     <button onClick={() => (count = 0)}>
    |                             ^^^^^^^^^
  The live prop `count` is assigned in the component that receives it.
  Its value belongs to the parent, and the next push would replace it. The prop `count` follows state, because `<Badge count={…}>` in example.tsx:14:7 passes it.

  Fix:  Keep what this component changes in a `$state` of its own, or share the value through a live context or a store.
```

This is accepted:

```tsx
export function Badge({ count }: { count: number }) {
  let hidden = $state(false);
  return (
    <button hidden={hidden} onClick={() => (hidden = count > 0)}>
      <span>{count}</span>
    </button>
  );
}

export function Box() {
  let count = $state(0);
  return (
    <div>
      <button onClick={() => count++}>Add</button>
      <Badge count={count} />
    </div>
  );
}
```

### SS1142

State bound to `value` or `checked` has a type the control cannot hold.

```tsx
export function Search() {
  let query = $state<string | null>(null);
  return <input value={query} onInput={(e) => (query = e.currentTarget.value)} />;
}
```

```text
SS1142  example.tsx:3:24

  3 |   return <input value={query} onInput={(e) => (query = e.currentTarget.value)} />;
    |                        ^^^^^
  `value` is bound to a value of type `string | null`, which the control cannot hold.
  A control's `value` is always text, so the state and the control would disagree.

  Fix:  Bind a `string` or a `number`: give the state a first value of that type, such as `$state(initial ?? "")`.
```

This is accepted:

```tsx
export function Search() {
  let query = $state<string>("");
  return <input value={query} onInput={(e) => (query = e.currentTarget.value)} />;
}
```

### SS1150

A `$client` body returns a value.

```tsx
export function Box() {
  const box = $ref<HTMLDivElement>();
  $client(() => {
    const io = new IntersectionObserver(() => {});
    io.observe(box);
    return () => io.disconnect();
  });
  $client(async () => {
    if (await document.fonts.ready) return 1;
  });
  $client(() => () => box.focus());
  return <div ref={box} tabindex="-1">Box</div>;
}
```

```text
SS1150  example.tsx:6:5

  6 |     return () => io.disconnect();
    |     ^^^^^^^^^^^^^^^^^^^^^^^^^^^^^
  A `$client` body returns nothing, and this one returns a value.
  A built page never removes an instance, so nothing would use it, and hot reload undoes by itself what the body set up.

  Fix:  Delete `return () => io.disconnect();`.
```

This is accepted:

```tsx
export function Box() {
  const box = $ref<HTMLDivElement>();
  $client(() => {
    if (box.hidden) return;
    const io = new IntersectionObserver((entries) => {
      return entries.length;
    });
    io.observe(box);
  });
  $client(async () => {
    await document.fonts.ready;
    return;
  });
  $client(() => [box].push(box));
  return <div ref={box} tabindex="-1">Box</div>;
}
```

### SS1200

A handler that is neither an inline function nor a client function.

```tsx
export function Clicker() {
  const handlers = { click: () => console.log("click") };
  return <button onClick={handlers.click}>Go</button>;
}
```

```text
SS1200  example.tsx:3:27

  3 |   return <button onClick={handlers.click}>Go</button>;
    |                           ^^^^^^^^^^^^^^
  `onClick` must be an inline function or the name of a client function.
  The compiler has to see the handler's code to compile it.

  Fix:  onClick={() => …}
```

This is accepted:

```tsx
export function Clicker() {
  let count = $state(0);
  function click() {
    count += 1;
  }
  return <button onClick={click}>{count}</button>;
}
```

### SS1201

A handler passed as a prop to another component.

```tsx
function Card({ onPick, label }: { onPick: () => void; label: string }) {
  return <p title={label}>{String(onPick)}</p>;
}

export function Picker() {
  let picked = $state(0);
  function pick() {
    picked += 1;
  }
  return (
    <div>
      <button onClick={pick}>{picked}</button>
      <Card onPick={pick} label="card" />
    </div>
  );
}
```

```text
SS1201  example.tsx:13:13

  13 |       <Card onPick={pick} label="card" />
     |             ^^^^^^^^^^^^^
  A handler is passed to the component `<Card>` as `onPick`.
  Two components compile separately, so a function cannot cross from one script to the other in version 1.

  Fix:  Handle the event on an element of this component. To tell a parent about it, change a store or a live context that both read.
```

This is accepted:

```tsx
function Card({ onPick, label }: { onPick: string; label: string }) {
  return <p title={label}>{onPick}</p>;
}

export function Picker() {
  let picked = $state(0);
  function pick() {
    picked += 1;
  }
  return (
    <div>
      <button onClick={pick}>{picked}</button>
      <Card onPick="pick" label="card" />
    </div>
  );
}
```

### SS1210

`load` on a static component, or on a host element without `use`.

```tsx
function Card() {
  return <p>Card</p>;
}

export function Page() {
  return <main><Card load="visible" /></main>;
}
```

```text
SS1210  example.tsx:6:22

  6 |   return <main><Card load="visible" /></main>;
    |                      ^^^^^^^^^^^^^^
  `load` is on `<Card>`, which is a static component.
  It has no client code, so there is no script whose loading `load` could decide.

  Fix:  Remove `load` from `<Card>`.
```

This is accepted:

```tsx
function Card() {
  return <button onClick={() => console.log("card")}>Card</button>;
}

export function Page() {
  return <main><Card load="visible" /></main>;
}
```

### SS1300

A projection or client-list row is neither one host element nor a component that returns one.

```tsx
function Name({ name }: { name: string }) {
  return <><li>{name}</li></>;
}

export function People({ people }: { people: { id: number; name: string }[] }) {
  let query = $state("");
  return (
    <div>
      <input value={query} onInput={(e) => (query = e.currentTarget.value)} />
      <ul>{people.filter((p) => p.name.includes(query)).map((p) => <Name key={p.id} name={p.name} />)}</ul>
    </div>
  );
}
```

```text
SS1300  example.tsx:10:68

  10 |       <ul>{people.filter((p) => p.name.includes(query)).map((p) => <Name key={p.id} name={p.name} />)}</ul>
     |                                                                    ^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^
  A row of this list is the component `<Name>`, and the compiler cannot see that it always returns one host element.
  The browser shows, hides and moves a row as one element, so the component needs a single `return`, at its end, of an element such as `<li>`, and a name the compiler can follow to its declaration.

  Fix:  Return one host element from the component, or write the element in the callback and put the component inside it: `<li key={item.id}>…</li>`.
```

This is accepted:

```tsx
function Name({ name }: { name: string }) {
  return <li>{name}</li>;
}

export function People({ people }: { people: { id: number; name: string }[] }) {
  let query = $state("");
  return (
    <div>
      <input value={query} onInput={(e) => (query = e.currentTarget.value)} />
      <ul>{people.filter((p) => p.name.includes(query)).map((p) => <Name key={p.id} name={p.name} />)}</ul>
    </div>
  );
}
```

### SS1301

A projection or client-list row has no `key`.

```tsx
function Name({ name }: { name: string }) {
  return <li>{name}</li>;
}

export function People({ people }: { people: { id: number; name: string }[] }) {
  let query = $state("");
  return (
    <div>
      <input value={query} onInput={(e) => (query = e.currentTarget.value)} />
      <ul>{people.filter((p) => p.name.includes(query)).map((p) => <li><Name name={p.name} /></li>)}</ul>
    </div>
  );
}
```

```text
SS1301  example.tsx:10:69

  10 |       <ul>{people.filter((p) => p.name.includes(query)).map((p) => <li><Name name={p.name} /></li>)}</ul>
     |                                                                     ^^
  The row `<li>` of this list has no `key`.
  The key names the row, so the build can check that no two rows are the same one.

  Fix:  <li key={p.id}>, with any string or number that no other row has in the place of `p.id`.
```

This is accepted:

```tsx
function Name({ name }: { name: string }) {
  return <li>{name}</li>;
}

export function People({ people }: { people: { id: number; name: string }[] }) {
  let query = $state("");
  return (
    <div>
      <input value={query} onInput={(e) => (query = e.currentTarget.value)} />
      <ul>{people.filter((p) => p.name.includes(query)).map((p) => <li key={p.id}><Name name={p.name} /></li>)}</ul>
    </div>
  );
}
```

### SS1310

A client-list row uses something that cannot run in the browser.

```tsx
interface Person {
  id: number;
  name: string;
  icon: JSX.Element;
}

export function People({ first }: { first: Person }) {
  let people = $state<Person[]>([]);
  return (
    <div>
      <button onClick={() => (people = [])}>Clear</button>
      <p>{first.name}</p>
      <ul>{people.map((p) => <li key={p.id}>{p.icon}</li>)}</ul>
    </div>
  );
}
```

```text
SS1310  example.tsx:13:46

  13 |       <ul>{people.map((p) => <li key={p.id}>{p.icon}</li>)}</ul>
     |                                              ^^^^^^
  `p.icon` in a row of this list has the type `Html`, which may be more than text.
  The browser makes the rows of a list held in state, and it writes only text and attributes into them, at once.

  Fix:  Give the field a type that is a `string` or a `number`, and write the element in the row itself.
```

This is accepted:

```tsx
interface Person {
  id: number;
  name: string;
  icon: string;
}

export function People({ first }: { first: Person }) {
  let people = $state<Person[]>([]);
  return (
    <div>
      <button onClick={() => (people = [])}>Clear</button>
      <p>{first.name}</p>
      <ul>{people.map((p) => <li key={p.id}>{p.icon}</li>)}</ul>
    </div>
  );
}
```

### SS1311

A component in a client-list row calls `$client`, whose body has no cleanup.

```tsx
function Clock() {
  let seconds = $state(0);
  $client(() => {
    setInterval(() => seconds++, 1000);
  });
  return <b>{seconds}</b>;
}

export function People() {
  let people = $state([{ id: 1, name: "Ada" }]);
  return (
    <div>
      <button onClick={() => (people = [])}>Clear</button>
      <ul>{people.map((p) => <li key={p.id}><b>{p.name}</b><Clock /></li>)}</ul>
    </div>
  );
}
```

```text
SS1311  example.tsx:14:61

  14 |       <ul>{people.map((p) => <li key={p.id}><b>{p.name}</b><Clock /></li>)}</ul>
     |                                                             ^^^^^
  `<Clock>` calls `$client`, and it is in a row of a list held in state.
  The browser removes such a row when its item goes, and a `$client` body has no cleanup, so nothing would stop what it started.

  Fix:  Use `$effect` in `<Clock>` and return a function that stops what it starts, or do this in the component that owns the list.
```

This is accepted:

```tsx
function Like({ name }: { name: string }) {
  let liked = $state(false);
  return <button onClick={() => (liked = !liked)}>{liked ? `Liked ${name}` : `Like ${name}`}</button>;
}

function Age({ years }: { years: number }) {
  return <i>{years}</i>;
}

function Clock() {
  let now = $state(0);
  $effect(() => {
    const timer = setInterval(() => (now = Date.now()), 1000);
    return () => clearInterval(timer);
  });
  return <b>{now}</b>;
}

export function People() {
  let people = $state([{ id: 1, name: "Ada", years: 36 }]);
  return (
    <div>
      <button onClick={() => (people = [])}>Clear</button>
      <ul>{people.map((p) => <li key={p.id}><b>{p.name}</b><Like name={p.name} /><Clock /><Age years={p.years} /></li>)}</ul>
    </div>
  );
}
```

### SS1312

A client list inside a client-list row.

```tsx
export function People() {
  let people = $state([{ id: 1, tags: ["red", "blue"] }]);
  return (
    <div>
      <button onClick={() => (people = [])}>Clear</button>
      <ul>{people.map((p) => <li key={p.id}>{p.tags.map((tag) => <b key={tag}>{tag}</b>)}</li>)}</ul>
    </div>
  );
}
```

```text
SS1312  example.tsx:6:46

  6 |       <ul>{people.map((p) => <li key={p.id}>{p.tags.map((tag) => <b key={tag}>{tag}</b>)}</li>)}</ul>
    |                                              ^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^
  A row of this list holds a list of its own.
  The browser makes the rows from one template, which has a fixed number of elements, so it cannot make an inner list for each row.

  Fix:  Flatten the data into one list before you assign it to state, or write the inner values as text: {item.tags.join(", ")}
```

This is accepted:

```tsx
export function People() {
  let people = $state([{ id: 1, tags: ["red", "blue"] }]);
  return (
    <div>
      <button onClick={() => (people = [])}>Clear</button>
      <ul>{people.map((p) => <li key={p.id}>{p.tags.join(", ")}</li>)}</ul>
    </div>
  );
}
```

### SS1320

A conditional branch contains a live root or an element another component binds.

```tsx
import { Results } from "./results.tsx";

export function Search() {
  let open = $state(false);
  return (
    <section>
      <button onClick={() => (open = !open)}>Search</button>
      {open && <div><Results /></div>}
    </section>
  );
}
```

```text
SS1320  src/components/search.tsx:8:16

  8 |       {open && <div><Results /></div>}
    |                ^^^^^^^^^^^^^^^^^^^^^^
  `<div>` is a branch of a condition on state, and it contains a live component.
  An inactive branch sits in a `<template>`, where the page entry cannot reach, so the component would never start.

  Fix:  <div hidden={!condition}><div>…</div></div>
```

This is accepted:

```tsx
import { Results } from "./results.tsx";

export function Search() {
  let open = $state(false);
  return (
    <section>
      <button onClick={() => (open = !open)}>Search</button>
      <div hidden={!open}><Results /></div>
    </section>
  );
}
```

### SS1400

A live context value is not an object literal of the provider's state.

```tsx
import type { Children } from "statosphere";

export const Config = $context.live<{ size: string; label: string }>();

export function Configurator({ children, label }: { children: Children; label: string }) {
  let size = $state("m");
  return (
    <form onReset={() => (size = "m")}>
      <Config.Provider value={{ size, label }}>{children}</Config.Provider>
    </form>
  );
}
```

```text
SS1400  example.tsx:9:39

  9 |       <Config.Provider value={{ size, label }}>{children}</Config.Provider>
    |                                       ^^^^^
  The field `label` of the value of `<Config.Provider>` is not state of this component.
  Consumers read and assign the state behind each field, so the compiler has to see which variable that is.

  Fix:  Write an object literal of `$state` variables, such as `<Config.Provider value={{ label }}>` with `let label = $state(…)`.
```

This is accepted:

```tsx
import type { Children } from "statosphere";

export const Config = $context.live<{ size: string }>();
export const Label = $context("none");

export function Configurator({ children, label }: { children: Children; label: string }) {
  let chosen = $state("m");
  return (
    <form onReset={() => (chosen = "m")}>
      <Config.Provider value={{ size: chosen }}>
        <Label.Provider value={label}>{children}</Label.Provider>
      </Config.Provider>
    </form>
  );
}
```

### SS1410

`use` on the root of a live component.

```tsx
import carousel from "./carousel.client.ts";

export function Slides() {
  let slide = $state(0);
  return <div use={carousel}><button onClick={() => (slide += 1)}>{slide}</button></div>;
}
```

```text
SS1410  example.tsx:5:15

  5 |   return <div use={carousel}><button onClick={() => (slide += 1)}>{slide}</button></div>;
    |               ^^^^^^^^^^^^^^
  `use` is on the root of the live component `Slides`.
  That element already starts the component's own script, and one root can start only one.

  Fix:  Put `use` on an element inside the root, or on an element around `<Slides>`.
```

This is accepted:

```tsx
import carousel from "./carousel.client.ts";

export function Slides() {
  let slide = $state(0);
  return <div><button onClick={() => (slide += 1)}>{slide}</button><div use={carousel}>Slides</div></div>;
}
```

### SS1420

A persisted store without a `key`.

```tsx
export const cart = $store({ count: 0 }, { persist: "local" });
```

```text
SS1420  example.tsx:1:53

  1 | export const cart = $store({ count: 0 }, { persist: "local" });
    |                                                     ^^^^^^^
  The store `cart` is persisted without a `key`.
  A key made from the file's path would lose every visitor's data when the file moves.

  Fix:  Name the storage key, such as `{ persist: "local", key: "cart" }`.
```

This is accepted:

```tsx
export const cart = $store({ count: 0 }, { persist: "local", key: "cart" });
export const drawer = $store({ open: false });
```

## Build errors

These are found when pages are discovered, rendered and written.

### SS2001

Two page files have the same route once param names are set aside.

```tsx
export default function AboutIndex() {
  return <main>About index</main>;
}
```

```text
SS2001  src/pages/about/index.tsx:1:1

  1 | export default function AboutIndex() {
    | ^
  `src/pages/about.tsx` and `src/pages/about/index.tsx` both have the route `/about/`.
  Both would build the same page, so one of them would overwrite the other.

  Fix:  Rename, move or delete `src/pages/about/index.tsx`, so each route has one file.
```

### SS2002

A dynamic route without `paths`.

```tsx
import type { PageProps } from "statosphere";

export default function Post({ params }: PageProps) {
  return <article>{params.slug}</article>;
}
```

```text
SS2002  src/pages/blog/[slug].tsx:1:1

  1 | import type { PageProps } from "statosphere";
    | ^
  `src/pages/blog/[slug].tsx` has the dynamic route `/blog/[slug]/` but exports no `paths` function.
  Without `paths` the build cannot know which pages the route has, so it would build none.

  Fix:  export const paths = async () => [{ params: { slug: "..." } }];
```

This is accepted:

```tsx
import type { PageProps } from "statosphere";

export const paths = () => [];

export default function Post({ params }: PageProps) {
  return <article>{params.slug}</article>;
}
```

### SS2003

`paths` returned the same params twice, or a dynamic-route page writes another page's output file.

```tsx
import type { PageProps } from "statosphere";

export const paths = () => [
  { params: { slug: "first" }, props: { n: 1 } },
  { params: { slug: "first" }, props: { n: 2 } },
];

export default function Post({ params }: PageProps) {
  return <article>{params.slug}</article>;
}
```

```text
SS2003  src/pages/blog/[slug].tsx:1:1

  1 | import type { PageProps } from "statosphere";
    | ^
  `paths` in `src/pages/blog/[slug].tsx` returns the params {"slug":"first"} more than once.
  Both entries would build the same page, so one of them would overwrite the other.

  Fix:  Give each entry of `paths` in `src/pages/blog/[slug].tsx` its own params, or remove the repeated entry.
```

This is accepted:

```tsx
import type { PageProps } from "statosphere";

export const paths = () => [
  { params: { slug: "first" }, props: { n: 1 } },
  { params: { slug: "second" }, props: { n: 1 } },
];

export default function Post({ params }: PageProps) {
  return <article>{params.slug}</article>;
}
```

### SS2004

The root layout file does not itself write `<html>` (outermost), `<head>` and `<body>`, or the component given to `renderPage` does not give such a document.

```tsx
import type { LayoutProps } from "statosphere";

export default function Root({ children }: LayoutProps) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
```

```text
SS2004  src/pages/_layout.tsx:1:1

  1 | import type { LayoutProps } from "statosphere";
    | ^
  The root layout `src/pages/_layout.tsx` does not write a `<head>` element itself.
  The build writes the doctype and puts stylesheet links and `<Head>` content into the `<head>` the root layout writes, so the root layout must write the whole document itself.
  A `<head>` rendered by a component the layout calls does not count.

  Fix:  Write `src/pages/_layout.tsx` so that its default export returns:
        <html lang="en">
          <head>
            <meta charset="utf-8" />
          </head>
          <body>{children}</body>
        </html>
```

This is accepted:

```tsx
import type { LayoutProps } from "statosphere";

export default function Root({ children }: LayoutProps) {
  return (
    <html lang="en">
      <head></head>
      <body>{children}</body>
    </html>
  );
}
```

### SS2005

A file in `public/` has the output path of a file the build writes.

```html
<!doctype html>
<title>About</title>
```

```text
SS2005  public/about/index.html:1:1

  1 | <!doctype html>
    | ^
  `public/about/index.html` has the output path `about/index.html`, which `src/pages/about.tsx` also writes.
  The built file would replace the public one, so the public file would never be served.

  Fix:  Rename or remove `public/about/index.html`, so that only `src/pages/about.tsx` writes `about/index.html`.
```

### SS2006

The text inside `<style>` or `<script>` could end the element early.

```tsx
const post = { title: "Closing tags: </script>" };

export default function Index() {
  return (
    <main>
      <script type="application/ld+json">{JSON.stringify(post)}</script>
    </main>
  );
}
```

```text
SS2006  src/pages/index.tsx:6:42

  6 |       <script type="application/ld+json">{JSON.stringify(post)}</script>
    |                                          ^^^^^^^^^^^^^^^^^^^^^^
  The text inside `<script>` in `src/pages/index.tsx` contains `</script`.
  The browser ends `<script>` at the first `</script`, so the rest of the text would be read as HTML.

  Fix:  Escape `<` inside the script's strings, as in `JSON.stringify(data).replaceAll("<", "\\u003c")`.
```

This is accepted:

```tsx
const post = { title: "Closing tags: </script>" };

export default function Index() {
  return (
    <main>
      <script type="application/ld+json">{JSON.stringify(post).replaceAll("<", "\\u003c")}</script>
    </main>
  );
}
```

### SS2010

A broken internal link.

```tsx
export default function Index() {
  return <main><a href="/missing/">Missing</a></main>;
}
```

```text
SS2010  src/pages/index.tsx:2:19

  2 |   return <main><a href="/missing/">Missing</a></main>;
    |                   ^^^^
  The page `/` links to `/missing/` in its `href` attribute, and the build writes nothing at that path.
  No page, built file, public file or redirect has that path, so a visitor who follows the link would get a 404.

  Fix:  Point `href` at an existing page, a file under `public/` or an imported asset, or add the page that `/missing/` names.
```

This is accepted:

```tsx
export default function Index() {
  return <main><a href="/robots.txt">Robots</a></main>;
}
```

### SS2020

A captured value is not JSON-serialisable at build time.

```tsx
export function Greeting({ label }: { label: string }) {
  let shown = $state("");
  return <button onClick={() => (shown = label)}>{shown}</button>;
}
```

```text
SS2020  src/components/greeting.tsx:3:42

  3 |   return <button onClick={() => (shown = label)}>{shown}</button>;
    |                                          ^
  The value captured here is not JSON: found a Date.
  Its type allowed it, but the value at build time cannot be written into the page.

  Fix:  Convert it in the component body before client code reads it.
```

### SS2030

A live context provider with a lazy `load`.

```tsx
import type { Children } from "statosphere";

export const Config = $context.live<{ size: string }>();

export function Configurator({ children }: { children?: Children }) {
  let open = $state(true);
  let size = $state("m");
  return (
    <form>
      <button type="button" onClick={() => (open = !open)}>
        {open ? "Close" : "Open"}
      </button>
      <Config.Provider value={{ size }}>{children}</Config.Provider>
    </form>
  );
}

export function Size() {
  const config = $use(Config);
  return <p>{config.size}</p>;
}
```

```text
SS2030  src/components/configurator.tsx:19:18

  19 |   const config = $use(Config);
     |                  ^^^^^^^^^^^^
  `Size` uses the live context `Config`, and the component that provides it is loaded with `load="visible"`.
  A provider attaches before the components that read it, so it cannot wait for its strategy.

  Fix:  Remove `load` where the component that provides `Config` is used.
```

### SS2040

Duplicate or invalid keys in a list.

```tsx
const people = [{ id: 1 }, { id: 1 }];

export function People() {
  let last = $state(false);
  return (
    <ul onClick={() => (last = !last)}>
      {people.filter((p) => !last || p.id === 1).map((p) => <li key={p.id}>{p.id}</li>)}
    </ul>
  );
}
```

```text
SS2040  src/components/people.tsx:7:8

  7 |       {people.filter((p) => !last || p.id === 1).map((p) => <li key={p.id}>{p.id}</li>)}
    |        ^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^
  Two rows of this list have the key "1".
  The browser finds each row through its own item, so every row needs one of its own.

  Fix:  Use a field that is unique in the list, such as an id.
```

This is accepted:

```tsx
const people = [{ id: 1 }, { id: 2 }];

export function People() {
  let last = $state(false);
  return (
    <ul onClick={() => (last = !last)}>
      {people.filter((p) => !last || p.id === 1).map((p) => <li key={p.id}>{p.id}</li>)}
    </ul>
  );
}
```

### SS2050

`$use` with no provider and no fallback.

```tsx
export const Site = $context<{ copyright: string }>();

export function Footer() {
  const { copyright } = $use(Site);
  return <footer>{copyright}</footer>;
}
```

```text
SS2050  src/components/footer.tsx:4:25

  4 |   const { copyright } = $use(Site);
    |                         ^^^^^^^^^^
  `Footer` uses the context `Site`, and no `<Site.Provider>` is around it.
  The components down to it, outermost first: `Root > Index > Footer`.

  Fix:  Render it inside `<Site.Provider value={…}>`; a provider in the root layout reaches every page.
```

This is accepted:

```tsx
export const Site = $context<{ copyright: string }>();
export const Year = $context(2026);

export function Footer() {
  const { copyright } = $use(Site);
  const year = $use(Year);
  return (
    <footer>
      {copyright} {year}
    </footer>
  );
}
```

### SS2060

A budget is exceeded.

```tsx
export default function Index() {
  let count = $state(0);
  return <button onClick={() => count++}>{count}</button>;
}
```

```text
SS2060  src/pages/index.tsx:1:1

  1 | export default function Index() {
    | ^^^^^^^^^^^^^^^^^^^^^^^^^^^^^
  The script of the component `Index` is 172 bytes with gzip, over the budget `component` of 20.
  Every page that uses the component downloads it for its visitors.

  Fix:  Move what only some visitors need to a component of its own, or import less in client code. Or raise `budgets: { component: 172 }` in the config, on purpose.
```

## Warnings

A warning does not stop a build.

### SS3010

Inline `style` attributes under a policy that blocks them.

```tsx
export default function Index() {
  return <p style="color: red">Sale</p>;
}
```

```text
SS3010  src/pages/index.tsx:1:1

  1 | export default function Index() {
    | ^
  The page `/` has a `style` attribute on `<p>`, and the policy of this site blocks it.
  A browser ignores the attribute, so the element loses that style.

  Fix:  Move the style to a stylesheet and a class, or allow it with `"style-src-attr": "'unsafe-inline'"` in `csp`.
```

This is accepted:

```tsx
export default function Index() {
  return <p class="sale">Sale</p>;
}
```

### SS3020

A capture over 10 KB in one instance.

```tsx
function Note({ note }: { note: { title: string; text: string } }) {
  let shown = $state("");
  return <button type="button" onClick={() => (shown = note.text)}>{shown}</button>;
}

export function People() {
  return <Note note={{ title: "Terms", text: "All of the terms. ".repeat(600) }} />;
}
```

```text
SS3020  src/components/people.tsx:3:56

  3 |   return <button type="button" onClick={() => (shown = note.text)}>{shown}</button>;
    |                                                        ^
  One instance of this component writes 10804 bytes of captured data into the page, over the limit of 10240.
  Every visitor downloads it with the HTML, whether or not they use the component.

  Fix:  Read fewer fields in client code, or fetch the data in the browser. `stato explain` lists what is captured.
```

This is accepted:

```tsx
function Note({ note }: { note: { title: string; text: string } }) {
  let shown = $state("");
  return <button type="button" onClick={() => (shown = note.title)}>{shown}</button>;
}

export function People() {
  return <Note note={{ title: "Terms", text: "All of the terms. ".repeat(600) }} />;
}
```

### SS3030

A projection with more than 2000 rows.

```tsx
const people = Array.from({ length: 2001 }, (_, index) => ({ id: index }));

export function People() {
  let first = $state(false);
  return (
    <ul onClick={() => (first = !first)}>
      {people.slice(0, first ? 1 : people.length).map((p) => <li key={p.id}>{p.id}</li>)}
    </ul>
  );
}
```

```text
SS3030  src/components/people.tsx:7:8

  7 |       {people.slice(0, first ? 1 : people.length).map((p) => <li key={p.id}>{p.id}</li>)}
    |        ^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^
  This list writes 2001 rows into the page, over the limit of 2000.
  Every row is in the HTML, and each update looks at every row.

  Fix:  Move the data behind an API and render the rows that are shown in a client list.
```

This is accepted:

```tsx
const people = Array.from({ length: 2000 }, (_, index) => ({ id: index }));

export function People() {
  let first = $state(false);
  return (
    <ul onClick={() => (first = !first)}>
      {people.slice(0, first ? 1 : people.length).map((p) => <li key={p.id}>{p.id}</li>)}
    </ul>
  );
}
```

## Checks in the browser

`stato dev` runs these in the page while you use it, and prints them in the overlay and the terminal. A build has none of them.

### SS4001

A binding's value computed in the browser from initial state differs from the server HTML.

```tsx
export function Agent() {
  let n = $state(0);
  return (
    <div>
      <button onClick={() => n++}>Add</button>
      <output>{`${n} ${navigator.userAgent}`}</output>
    </div>
  );
}

export default function Page() {
  return <Agent />;
}
```

```text
SS4001  example.tsx:6:16

  6 |       <output>{`${n} ${navigator.userAgent}`}</output>
    |                ^^^^^^^^^^^^^^^^^^^^^^^^^^^^^
  The browser computes "0 Mozilla/5.0" here from the initial state, but the server HTML has "0 Node.js/24".
  The two must agree, because attaching never rewrites the HTML: the page would keep the server's value until the state changes.

  Fix:  Use only state, props and constants in the expression. Read the clock, the locale or `navigator` in an event handler and assign the result to state.
```

This is accepted:

```tsx
export function Meter({ unit }: { unit: string }) {
  let n = $state(0);
  return (
    <div>
      <button onClick={() => n++}>Add</button>
      <output>{`${n} ${unit}`}</output>
      <p style={`--progress:${n};color:red`} class={["bar", n > 1 && "full"]} title={n > 1 ? "Full" : undefined}>Bar</p>
      <p style={{ width: `${n}px`, "--n": n }} aria-hidden={n > 1}>Width</p>
      <button disabled={n > 1} aria-pressed={n > 1}>Off</button>
    </div>
  );
}

export default function Page() {
  return <Meter unit="km" />;
}
```

### SS4002

An effect loop: the hundredth consecutive pass of one flush, which ends there.

```tsx
export function Loop() {
  let n = $state(0);
  $effect(() => {
    n = n + 1;
  });
  return <output>{n}</output>;
}

export default function Page() {
  return <Loop />;
}
```

```text
SS4002  example.tsx:3:3

  3 |   $effect(() => {
    |   ^^^^^^^^^^^^^^^
  This effect of `Loop` keeps assigning state that an effect reads: one flush ran 100 passes and was ended.
  Each new value runs the effects again, so a build, which has no such limit, would hang the page here.

  Fix:  Assign the state only when its value has to change, or compute the value with `$derived(…)`.
```

This is accepted:

```tsx
export function Loop() {
  let n = $state(0);
  $effect(() => {
    if (n < 50) n = n + 1;
  });
  return <output>{n}</output>;
}

export default function Page() {
  return <Loop />;
}
```

### SS4003

An element toggled with `hidden` is still displayed.

```tsx
export function Panel() {
  let open = $state(false);
  return (
    <div>
      <button onClick={() => (open = !open)}>Toggle</button>
      <p hidden={!open} style="display: flex">Text</p>
    </div>
  );
}

export default function Page() {
  return <Panel />;
}
```

```text
SS4003  example.tsx:6:18

  6 |       <p hidden={!open} style="display: flex">Text</p>
    |                  ^^^^^^
  This element is hidden, but it is still displayed: a stylesheet gives it `display: flex`.
  The `hidden` attribute loses to any `display` rule of the site.

  Fix:  [hidden] { display: none !important; }
```

This is accepted:

```tsx
export function Panel() {
  let open = $state(false);
  return (
    <div style="display: flex">
      <button onClick={() => (open = !open)}>Toggle</button>
      <p hidden={!open}>Text</p>
    </div>
  );
}

export default function Page() {
  return <Panel />;
}
```

### SS4004

A marker or data island the chunk expects is missing from the DOM.

```tsx
export function Note() {
  let n = $state(0);
  return (
    <p>
      Notes
      <div onClick={() => n++}>{n}</div>
    </p>
  );
}

export default function Page() {
  return <Note />;
}
```

```text
SS4004  example.tsx:6:7

  6 |       <div onClick={() => n++}>{n}</div>
    |       ^^^^^^^^^^^^^^^^^^^^^^^^^
  The script of `Note` needs this element, and the page does not have it inside the component's root.
  The browser's HTML parser moves an element out of a parent that may not hold it, such as a `<div>` out of a `<p>`, and a script can remove it.

  Fix:  Put the element in a parent that HTML allows for it: for example, use `<div>` where the parent is a `<p>`.
```

This is accepted:

```tsx
export function Note() {
  let n = $state(0);
  return (
    <div>
      Notes
      <div onClick={() => n++}>{n}</div>
    </div>
  );
}

export default function Page() {
  return <Note />;
}
```

### SS4005

A client-list key is duplicated or missing at run time.

```tsx
export function People() {
  let people = $state([{ id: 1, name: "Ada" }]);
  $client(() => {
    people = [{ id: 1, name: "Ada" }, { id: 1, name: "Grace" }];
  });
  return <ul>{people.map((p) => <li key={p.id}>{p.name}</li>)}</ul>;
}

export default function Page() {
  return <People />;
}
```

```text
SS4005  example.tsx:6:15

  6 |   return <ul>{people.map((p) => <li key={p.id}>{p.name}</li>)}</ul>;
    |               ^^^^^^^^^^
  A row of this list has the key `1`.
  The browser finds each row by its key, so a row that shares one can be made again at every change and lose the focus and what was typed in it.

  Fix:  Use a field that every item has and that is unique in the list, such as an id.
```

This is accepted:

```tsx
export function People() {
  let people = $state([{ id: 1, name: "Ada" }]);
  $client(() => {
    people = [{ id: 1, name: "Ada" }, { id: 2, name: "Grace" }];
  });
  return <ul>{people.map((p) => <li key={p.id}>{p.name}</li>)}</ul>;
}

export default function Page() {
  return <People />;
}
```

### SS4006

A `$resource` fetcher ignored its `signal`.

```tsx
const load = (signal?: AbortSignal): Promise<string[]> => (signal?.aborted ? Promise.reject(signal.reason) : Promise.resolve(["Ada", "Grace"]));

export function Names() {
  const names = $resource(() => load(), { initial: ["Ada"] });
  return <p>{names.value.length}</p>;
}

export default function Page() {
  return <Names />;
}
```

```text
SS4006  example.tsx:4:17

  4 |   const names = $resource(() => load(), { initial: ["Ada"] });
    |                 ^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^
  The fetcher of `names` returned without reading `signal`.
  A new request ends the one before it through that signal, so this one would run to its end with nobody waiting for its answer.

  Fix:  Take `signal` from the argument and pass it on, as in `({ signal }) => fetch(url, { signal })`, before the first `await`.
```

This is accepted:

```tsx
const load = (signal?: AbortSignal): Promise<string[]> => (signal?.aborted ? Promise.reject(signal.reason) : Promise.resolve(["Ada", "Grace"]));

export function Names() {
  const names = $resource(({ signal }) => load(signal), { initial: ["Ada"] });
  return <p>{names.value.length}</p>;
}

export default function Page() {
  return <Names />;
}
```
