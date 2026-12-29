# Types of components and attributes

The types of children, of props that go on to an element, and how a value becomes an attribute.

## Children

```tsx src/components/panel.tsx
import type { Children } from "statosphere";

export function Panel({ title, children }: { title: Children; children?: Children }) {
  return (
    <section>
      <h2>{title}</h2>
      {children}
    </section>
  );
}
```

| Type | Accepts |
| --- | --- |
| `Children` | All that JSX can show: elements, text, numbers, `null`, `false`, a promise, and arrays of these. Use it for `children` and for any prop that a page fills |
| `JSX.Element` | One piece of markup: what `<b>x</b>` and a component give. Not a string and not `null`. Use it for what a function returns |
| `string` | Only text, so you may call `children.split("\n")` |
| `(value: T) => Children` | A function, written between the tags or as an attribute |

What stands between the tags has to fit the type: text and an element together are `Children`, never a `string`.

## The attributes of an element as props

```tsx src/components/badge.tsx
import type { Children } from "statosphere";

type Props<Tag extends keyof JSX.IntrinsicElements> = Omit<JSX.IntrinsicElements[Tag], "children"> & { children?: Children };

export interface BadgeProps extends Props<"span"> {
  tone?: "plain" | "loud";
}

export function Badge({ tone = "plain", class: look, style, ...props }: BadgeProps) {
  return <span data-tone={tone} class={["badge", look]} style={style} {...props} />;
}

export function Field({ label, id, ...props }: Omit<Props<"input">, "id" | "type"> & { label: string; id: string }) {
  return (
    <p>
      <label for={id}>{label}</label>
      <input id={id} type="text" {...props} />
    </p>
  );
}
```

```tsx src/pages/index.tsx
import { Badge, Field } from "../components/badge";
import { Panel } from "../components/panel";

export default () => (
  <main>
    <Panel title={<em>Status</em>}>
      <Badge tone="loud" class={{ big: true }} title="Since Monday" data-kind="new">New</Badge>
      <Field label="Name" id="name" required maxlength={40} />
    </Panel>
  </main>
);
```

- `JSX.IntrinsicElements["button"]` holds the attributes, the `data-*` names and the typed handlers of `<button>`. `JSX` is global: no import.
- Take away with `Omit` what the component sets itself. The rest goes on with `{...props}`, `children` included, and state and handlers of the page work through it.
- `class` is a reserved word, so a pattern renames it: `class: look`. Its type takes a string, an array and `{ name: boolean }`, and an array may hold another, so `class={["badge", look]}` joins them all. `style` is a string or an object: `{ ...own, ...(style as object) }` joins two objects only.
- An attribute has the type `string | number | boolean | null | undefined`. Narrow what your component reads: `tone?: "plain" | "loud"`.
- The names are those of HTML, with recent ones: `popover="hint"`, `command`, `commandfor`, `closedby`, `interestfor`. For one that is missing, or for an element of your own, extend the types in a `.d.ts` file under `src/`:

```ts src/elements.d.ts
declare namespace JSX {
  interface HTMLElementAttributes {
    "my-hint"?: string;
  }
  interface IntrinsicElements {
    "my-card": HTMLElementAttributes & Handlers<HTMLElement>;
  }
}
```

## What a value becomes

| Attribute | `true` | `false` | `null`, `undefined` |
| --- | --- | --- | --- |
| `disabled`, `hidden`, `open` and other booleans of HTML | present | absent | absent |
| `aria-*`, `draggable`, `contenteditable`, `spellcheck` | `"true"` | `"false"` | absent |
| `data-*` and all others | present, empty | absent | absent |

`data-active={on}` is written as `data-active=""`, so CSS tests `[data-active]`, not `[data-active="true"]`. `aria-pressed={on}` gets the words: `[aria-pressed="true"]`. For words in a `data-*` attribute, write `data-active={String(on)}`.

## Properties that are no attributes

`indeterminate`, `scrollTop`, `volume` and `selectedIndex` exist only in the browser, so JSX does not take them. Set them in an effect:

```tsx src/components/all.tsx
export function All({ some = true }: { some?: boolean }) {
  let mixed = $state(some);
  const box = $ref<HTMLInputElement>();
  $effect(() => {
    box.indeterminate = mixed;
  });
  return <input type="checkbox" aria-label="All" ref={box} onChange={() => (mixed = false)} />;
}
```
