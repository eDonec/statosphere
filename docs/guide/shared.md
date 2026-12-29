# Shared state

Values for a whole page, state shared by components, and stores that last between visits and across tabs.

| Need | Use |
| --- | --- |
| A child follows a value of its parent | A prop. Nothing else is needed |
| A child changes something of its parent | A handler prop, `onPick` |
| A value of the build for everything below: language, texts, theme | `$context` |
| State that several components inside one component read and change | `$context.live` |
| State of a page that the parts of a component read, while the page changes it | A provider that takes it as a prop |
| State of components that have no parent in common, or that lasts | `$store` |

All three are declared at module scope. Give a context or a store a file of its own.

## Context of the build

```tsx src/texts.ts
export const Texts = $context<{ locale: string; greeting: string }>();
```

```tsx src/components/hello.tsx
import { Texts } from "../texts";

export function Hello() {
  const { greeting } = $use(Texts);
  return <p>{greeting}</p>;
}
```

`$context<T>(fallback)` gives a value where no provider is above. Without a provider and a fallback the build stops (`SS2050`).

The readers follow a value that follows state, as they do a prop. Write it as an object in place, `value={{ percent }}`, and read `bar.percent` or `{ percent }`. They cannot assign it (`SS1900`).

## Live context

For parts that a page puts together itself, such as `<Tabs>` with `<Tab>` and `<Panel>` inside, and for anything that may stand on a page twice: each provider has state of its own, while a store is one for the whole page.

The value of the provider is an object written in place. What is inside reads the fields, and assigns those that are a `$state` of the provider.

```tsx src/components/configurator.tsx
import type { Children } from "statosphere";

export const Config = $context.live<{ size: string; count: number }>();

export function Configurator({ children }: { children: Children }) {
  let size = $state("m");
  let count = $state(1);

  return (
    <form>
      <Config.Provider value={{ size, count }}>{children}</Config.Provider>
      <output>{size}</output>
    </form>
  );
}

export function SizePicker({ sizes }: { sizes: string[] }) {
  const config = $use(Config);

  return (
    <fieldset>
      {sizes.map((size) => (
        <button type="button" aria-pressed={config.size === size} onClick={() => (config.size = size)}>{size}</button>
      ))}
    </fieldset>
  );
}
```

- A field may also be a prop, a `$derived`, a handler or a function, and is then read-only: `value={{ open, onOpenChange }}`. `npx statosphere guide library` shows it.
- Write `const config = $use(Config)` and read `config.size`. No destructuring for a live context.
- The component that provides may return `<Config.Provider>` itself, with any children. It then adds no element to the page, only an empty `<template>` before the children, which `:first-child` and `+` in CSS count. Then it takes no `load`, and as a side of a condition or a row of a list it needs an element around it.
- One with an element may have a `load`: what reads the context waits.
- A consumer must stand inside the provider in the page.

## Stores

```tsx src/stores/cart.ts
export interface Item {
  id: string;
  count: number;
}

export const cart = $store({ items: [] as Item[], note: "" }, { persist: "local", key: "shop-cart", version: 1 });

export function add(id: string): void {
  const known = cart.items.some((item) => item.id === id);
  cart.items = known
    ? cart.items.map((item) => (item.id === id ? { ...item, count: item.count + 1 } : item))
    : [...cart.items, { id, count: 1 }];
}
```

```tsx src/stores/theme.ts
export const theme = $store(
  { mode: "light" as "light" | "dark" },
  {
    persist: "local",
    key: "shop-theme",
    version: 2,
    migrate: (old) => ({ mode: (old as { night?: boolean }).night ? "dark" : "light" }),
    reflect: { mode: "data-theme" },
  },
);
```

```tsx src/components/bar.tsx
import { add, cart } from "../stores/cart";
import { theme } from "../stores/theme";

export function Bar() {
  const total = $derived(cart.items.reduce((sum, item) => sum + item.count, 0));

  return (
    <div>
      <span hidden={total === 0}>{total}</span>
      <button type="button" onClick={() => add("lamp")}>Add a lamp</button>
      <button type="button" aria-pressed={theme.mode === "dark"} onClick={() => (theme.mode = theme.mode === "dark" ? "light" : "dark")}>
        Dark
      </button>
    </div>
  );
}
```

```tsx src/pages/index.tsx
import { Bar } from "../components/bar";
import { Configurator, SizePicker } from "../components/configurator";
import { Hello } from "../components/hello";
import { Texts } from "../texts";

export default function Home() {
  return (
    <Texts.Provider value={{ locale: "en", greeting: "Hello" }}>
      <main>
        <Hello />
        <Bar />
        <Configurator>
          <SizePicker sizes={["s", "m", "l"]} />
        </Configurator>
      </main>
    </Texts.Provider>
  );
}
```

- `export const name = $store({ … }, { … })`. A component uses it only as `name.field`: give a function the fields, `price(draft.adults, draft.children)`, not the store. Replace the fields, never mutate them.
- Every link loads a new page, so state that must outlive one needs `persist`: `"local"` for good and across tabs, `"session"` for one tab. `persist` needs a `key` that is unique on the domain (`SS1420`).
- The HTML shows the first value, because the build cannot see the visitor's storage. The stored value is put in at the start. Begin with something neutral, such as a hidden badge.
- `reflect` writes a field to `<html data-theme="…">` before the first paint, for CSS: `[data-theme="dark"] { … }`. Use it for a theme, so nothing flashes. The small script that does it stands on every page with a component that uses the store, and the policy allows it.
- When the shape of a store changes, raise `version` and give `migrate(old, version)`. Without `migrate` older data is dropped.
- A list from a store is a list held in state: `npx statosphere guide lists`.
