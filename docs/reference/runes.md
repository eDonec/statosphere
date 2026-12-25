# Runes, exports and attributes

A **rune** is a word that starts with `$`. It looks like a function, but it is an instruction to the compiler. You do not import runes, and they do not exist in the browser.

**Runes:**
[`$state`](#state) ·
[`$derived`](#derived) ·
[`$effect`](#effect) ·
[`$client`](#client) ·
[`$ref`](#ref) ·
[`$resource`](#resource) ·
[`$context`](#context) ·
[`$context.live`](#contextlive) ·
[`$use`](#use) ·
[`$store`](#store) ·
[`$id`](#id) ·
[`$dev`](#dev)

**In JSX:**
[attributes](#attributes) ·
[events](#events) ·
[conditions](#conditions) ·
[lists](#lists) ·
[live props](#live-props) ·
[`load`](#load) ·
[behaviours and `use`](#behaviours)

**From `statosphere`:**
[pages](#pages) ·
[`Head`](#head) ·
[`raw`](#raw) ·
[`defineConfig`](#defineconfig) ·
[types](#types)

Two terms come back everywhere. **Browser code** is the code of a component that runs in the browser: handlers, the functions you give to `$client`, `$effect` and `$resource`, and the functions these call. **Top level** means directly in the body of the component, not inside an `if`, a loop or another function. [Concepts](../concepts.md) explains both.

## `$state`

A value that changes in the browser.

```tsx
export function Counter({ start = 0 }: { start?: number }) {
  let count = $state(start);
  return <button type="button" onClick={() => (count += 1)}>Clicked {count} times</button>;
}
```

- Declare it with `let` at the top level of a component, with one name on the left ([SS1100](diagnostics.md#ss1100)).
- Change it with an assignment: `=`, `+=`, `++` and so on. Only browser code may assign it ([SS1101](diagnostics.md#ss1101)).
- Replace arrays and objects. `items.push(x)` and `user.name = "x"` are refused ([SS1102](diagnostics.md#ss1102)). Write `items = [...items, x]` and `user = { ...user, name: "x" }`. In development the values are frozen, so a change the compiler cannot see throws an error.
- The first value is computed at build time. If it is not written out as a literal, it is put into the page as a [capture](../concepts.md#captures).
- For an empty array or `null`, give the type: `$state<string[]>([])`.
- A component has at most 31 of them ([SS1103](diagnostics.md#ss1103)). A `$resource` counts as three, and each [live prop](#live-props) as one.

The page is updated when the handler or callback returns. In an `async` function it is also updated before each `await`.

## `$derived`

A value computed from state. It is always up to date.

```tsx
export function Seats({ max }: { max: number }) {
  let taken = $state(0);
  const left = $derived(max - taken);
  return (
    <p>
      <button type="button" disabled={left === 0} onClick={() => (taken += 1)}>Take a seat</button> {left} left
    </p>
  );
}
```

- Declare it with `const` at the top level of a component ([SS1100](diagnostics.md#ss1100)).
- A plain `const` that reads state is refused, because it would be computed once and never again ([SS1105](diagnostics.md#ss1105)). An `if` in the component body that reads state is refused for the same reason ([SS1104](diagnostics.md#ss1104)).
- An expression inside the JSX, and a function, need no `$derived`.
- It may not assign state ([SS1101](diagnostics.md#ss1101)). It runs when it is read, so keep it free of side effects.
- You may take it apart with `const { first, rest } = $derived(…)`. Defaults, nesting, renaming and `...rest` are not supported there.

## `$effect`

Runs a function once when the component starts, and again each time a value it reads has changed.

```tsx
export function TitleCounter() {
  let count = $state(0);

  $effect(() => {
    document.title = `${count} new`;
  });

  return <button type="button" onClick={() => (count += 1)}>Add</button>;
}
```

It may return a function that cleans up. That one runs before the next run:

```tsx
export function Clock() {
  let running = $state(false);
  let time = $state("");

  $effect(() => {
    if (!running) return;
    const timer = setInterval(() => (time = new Date().toLocaleTimeString()), 1000);
    return () => clearInterval(timer);
  });

  return (
    <p>
      <button type="button" aria-pressed={running} onClick={() => (running = !running)}>Run</button> {time}
    </p>
  );
}
```

- Write it as a statement at the top level, with the function in place. The function is not `async`.
- It follows the state, derived values, props, stores and resources that it reads, also through functions of the component. A read inside a timer or after an `await` counts too, and so does `count += 1`, which reads `count`. You do not list anything.
- Effects run after the page is updated, in the order you wrote them.
- An effect that changes what it reads runs again, and may never end. Development reports that ([SS4002](diagnostics.md#ss4002)).

To compute a value, use `$derived`. To react to a click, use the handler.

## `$client`

Runs a function once when the component starts in the browser. It is the place for observers, timers and listeners on `window`.

```tsx
export function WindowWidth() {
  let width = $state(0);

  $client(() => {
    const measure = () => (width = window.innerWidth);
    measure();
    addEventListener("resize", measure);
  });

  return <p hidden={width === 0}>Your window is {width} pixels wide.</p>;
}
```

- Write it as a statement at the top level, with the function in place. The function may be `async`.
- It returns nothing ([SS1150](diagnostics.md#ss1150)). A component stays until the visitor leaves the page, so there is nothing to clean up. Use `$effect` when there is.
- It runs before the effects, and after the refs are found.

## `$ref`

The element itself, for browser code.

```tsx
export function Clip({ src }: { src: string }) {
  const video = $ref<HTMLVideoElement>();
  return (
    <div>
      <video ref={video} src={src} muted playsinline />
      <button type="button" onClick={() => video.play()}>Play</button>
    </div>
  );
}
```

`$ref.all` gives an array, for elements in a loop:

```tsx
export function Swatches({ colours }: { colours: string[] }) {
  const buttons = $ref.all<HTMLButtonElement>();
  return (
    <div>
      {colours.map((colour) => (
        <button type="button" ref={buttons}>{colour}</button>
      ))}
      <button type="button" onClick={() => buttons[0]?.focus()}>First</button>
    </div>
  );
}
```

- Declare it with `const` at the top level, and put it on an HTML element with `ref={name}`. A ref on no element is an error ([SS1112](diagnostics.md#ss1112)).
- Use `$ref` for one element and `$ref.all` for several ([SS1110](diagnostics.md#ss1110)).
- Only browser code can read it, since there is no element at build time ([SS1111](diagnostics.md#ss1111)).

## `$resource`

A request from the browser, with its loading state and its error. A newer request cancels an older one.

```tsx
interface Weather {
  degrees: number;
}

export function Weather({ city }: { city: string }) {
  let unit = $state("c");
  const weather = $resource(async ({ signal }) => {
    const response = await fetch(`/api/weather?city=${city}&unit=${unit}`, { signal });
    if (!response.ok) throw new Error(`The API answered ${response.status}`);
    return (await response.json()) as Weather;
  });

  return (
    <section aria-busy={weather.loading}>
      <button type="button" onClick={() => (unit = unit === "c" ? "f" : "c")}>Change unit</button>
      <button type="button" onClick={weather.refresh}>Refresh</button>
      {weather.value && <p>{weather.value.degrees} degrees</p>}
      <p hidden={!weather.error}>The weather did not arrive.</p>
    </section>
  );
}
```

| Member | Holds |
| ------ | ----- |
| `value` | The last good answer. Before the first one, `initial`, or `undefined` without it |
| `loading` | `true` during a request |
| `error` | What the last request threw. It is cleared by the next good answer |
| `refresh()` | Starts a request and cancels the one that is running |

| Option | Meaning |
| ------ | ------- |
| `initial` | The value at build time. It is written into the page |
| `when` | `"attach"`, the default: ask at the start, and again when state that the function reads changes. `"manual"`: ask only on `refresh()` |

- Declare it with `const` at the top level. Write the function, and the options if any, in place.
- Pass `signal` to `fetch`. Without it an older request cannot be cancelled ([SS4006](diagnostics.md#ss4006)).
- An answer such as 404 is not an error unless you throw.
- Nothing is requested at build time. To read data at build time, make the component `async` instead.
- To test `error`, write `error ? <p>…</p> : null` or bind `hidden`. Its type is `unknown`, so `error && <p>…</p>` is a type error.

An API on another address has to be allowed in the [policy](../hosting.md#content-security-policy).

## `$context`

Passes a value down the tree at build time, without a prop on each component between. Nothing of it reaches the browser.

```tsx
import type { Children } from "statosphere";

export const Language = $context<{ code: string; home: string }>();

export function InEnglish({ children }: { children: Children }) {
  return <Language.Provider value={{ code: "en", home: "Home" }}>{children}</Language.Provider>;
}

export function HomeLink() {
  const language = $use(Language);
  return <a href={`/${language.code}/`}>{language.home}</a>;
}
```

- Declare it with `const` at the top of a file.
- `$context(fallback)` takes a value to use when there is no provider. Without a provider and without a fallback the build stops ([SS2050](diagnostics.md#ss2050)).
- The provider takes `value` and children.

## `$context.live`

State that an outer component owns and that components inside it read and change.

```tsx
import type { Children } from "statosphere";

export const Choice = $context.live<{ size: string }>();

export function Chooser({ children }: { children: Children }) {
  let size = $state("m");
  return (
    <form>
      <Choice.Provider value={{ size }}>{children}</Choice.Provider>
      <output>{size}</output>
    </form>
  );
}

export function SizeButton({ size }: { size: string }) {
  const choice = $use(Choice);
  return (
    <button type="button" aria-pressed={choice.size === size} onClick={() => (choice.size = size)}>
      {size}
    </button>
  );
}
```

```tsx
import { Chooser, SizeButton } from "../components/chooser";

export default function Shirt() {
  return (
    <main>
      <Chooser>
        <SizeButton size="s" />
        <SizeButton size="m" />
      </Chooser>
    </main>
  );
}
```

- The value is an object written in place whose fields are `$state` variables of that component: `{ size }` or `{ size: chosen }` ([SS1400](diagnostics.md#ss1400)).
- Those inside write `const choice = $use(Choice)` and use `choice.size`. They cannot take it apart with a pattern.
- They must be inside the provider ([SS2050](diagnostics.md#ss2050)).
- The component with the provider cannot load late ([SS2030](diagnostics.md#ss2030)).

## `$use`

`const name = $use(Context)` reads the nearest provider of a [`$context`](#context) or a [`$context.live`](#contextlive). It is the whole right side of a `const` at the top level of a component. It has nothing to do with the [`use`](#behaviours) attribute.

## `$store`

State that belongs to no component. Any component on the page can read and change it.

**`src/stores/cart.ts`**

```ts
interface Line {
  id: string;
  name: string;
}

export const cart = $store({ lines: [] as Line[] }, { persist: "local", key: "my-shop-cart" });

export function addToCart(line: Line): void {
  cart.lines = [...cart.lines, line];
}
```

**`src/components/cart.tsx`**

```tsx
import { addToCart, cart } from "../stores/cart";

export function CartCount() {
  return <span hidden={cart.lines.length === 0}>{cart.lines.length}</span>;
}

export function AddToCart({ id, name }: { id: string; name: string }) {
  return <button type="button" onClick={() => addToCart({ id, name })}>Add to cart</button>;
}
```

- Declare it at the top of a file as `export const name = $store({ … })`, with the options written in place.
- Components use it as `store.field`. Replace a field, as with `$state`.
- At build time it has its first value.

| Option | Meaning |
| ------ | ------- |
| `persist` | `"local"` keeps the fields in `localStorage`, across tabs and visits. `"session"` keeps them in `sessionStorage`, for one tab. Without it, they are gone on the next page |
| `key` | The name in the storage. Required with `persist` ([SS1420](diagnostics.md#ss1420)). Do not change it later, or visitors lose what they had |
| `version` | A number, `1` if you leave it out. Raise it when you change the shape of the fields |
| `migrate` | `(old, version) => fields`. Turns what an older version stored into the new shape. Without it, old data is dropped |
| `reflect` | `{ field: "data-name" }`. Writes a field as an attribute on `<html>` before the page is first painted |

`reflect` is for things that would flash, such as a dark theme:

**`src/stores/theme.ts`**

```ts
export const theme = $store({ mode: "light" }, { persist: "local", key: "my-site-theme", reflect: { mode: "data-theme" } });
```

The stylesheet then uses `[data-theme="dark"]`. The attribute is written on pages that have a component using the store.

Data in storage can be old, broken or edited by the visitor. Text that cannot be read as this store is ignored, but the values inside it are not checked.

## `$id`

An id that is unique on the page and the same in each build. Use it to connect elements.

```tsx
export function Field({ label }: { label: string }) {
  const id = $id();
  return (
    <p>
      <label for={id}>{label}</label> <input id={id} />
    </p>
  );
}
```

## `$dev`

`true` in development, `false` in a build. The build removes code that only runs when it is `true`.

```tsx
export function Track() {
  return <button type="button" onClick={() => { if ($dev) console.log("clicked"); }}>Buy</button>;
}
```

## Attributes

Write attributes as in HTML: `class`, `for`, `tabindex`, `maxlength`. A React name such as `className` is an error that names the right one ([SS1010](diagnostics.md#ss1010)).

| Attribute | `true` | `false` | `null`, `undefined` |
| --------- | ------ | ------- | ------------------- |
| `hidden`, `disabled`, `checked` and the like | there | not there | not there |
| `aria-*` | `"true"` | `"false"` | not there |
| all others, `data-*` too | there, empty | not there | not there |

- `class` also takes an array or an object: `class={["tab", active && "is-active"]}`, `class={{ tab: true, "is-active": active }}`.
- `style` also takes an object with CSS names: `style={{ "--progress": percent, "font-size": "2rem" }}`.
- Text is always escaped. In an address that is not a fixed text, only `http:`, `https:`, `mailto:`, `tel:`, relative addresses and `#fragments` pass, and on the `src` of media also `data:image/` and `blob:`. Anything else, such as `javascript:` or `sms:`, becomes `#`.
- `value` and `checked` can be bound to state. Read the visitor's input in a handler: `<input value={text} onInput={(event) => (text = event.currentTarget.value)} />`, and for a checkbox `<input type="checkbox" checked={on} onChange={(event) => (on = event.currentTarget.checked)} />`. For `value` the state is a string or a number, for `checked` a boolean ([SS1142](diagnostics.md#ss1142)).
- A few `data-` names belong to the compiler, such as `data-c`, `data-r` and `data-p` ([SS1012](diagnostics.md#ss1012)). You may read `data-enhanced` in CSS: a live component gets it when its script has started.
- Text that changes and stands beside other text is wrapped in a `<span>`. To avoid it, write one expression: `` {`Clicked ${count} times`} ``.

An element that you hide with `hidden` can still show if your CSS gives it a `display`. Add `[hidden] { display: none !important; }` to your stylesheet.

## Events

`on` and the event name: `onClick`, `onInput`, `onKeyDown`, `onPointerEnter`. Add `Capture` for the capture phase.

```tsx
export function Search() {
  let text = $state("");
  let asked = $state("");

  function submit(event: SubmitEvent) {
    event.preventDefault();
    asked = text;
  }

  return (
    <form onSubmit={submit}>
      <input type="search" aria-label="Search" value={text} onInput={(event) => (text = event.currentTarget.value)} />
      <button>Search</button>
      <output>{asked}</output>
    </form>
  );
}
```

- A handler is a function written in place, the name of a function of the component, or a resource's `refresh` ([SS1200](diagnostics.md#ss1200)).
- It goes on an HTML element. It cannot be passed to a component ([SS1201](diagnostics.md#ss1201)).
- A handler that assigns a plain variable or a prop is refused. Make it state ([SS1133](diagnostics.md#ss1133)).

## Conditions

```tsx
export function Answer({ text }: { text: string }) {
  let open = $state(false);
  return (
    <div>
      <button type="button" onClick={() => (open = !open)}>{open ? "Hide" : "Show"}</button>
      {open && <p>{text}</p>}
    </div>
  );
}
```

- `{condition && <A />}` and `{condition ? <A /> : <B />}` are supported, also one inside the other.
- When the condition reads state, each side is one HTML element, or a component that writes one ([SS1120](diagnostics.md#ss1120)). It is a real element that is moved in and out, so an input inside it keeps its text.
- Such a side cannot hold a live component ([SS1320](diagnostics.md#ss1320)). Keep the element and bind `hidden` instead: `<div hidden={!open}>…</div>`.
- The side that is not shown is still in the page source. Do not use it for secrets.
- A condition that reads no state has no rules.

## Lists

A `.map()` over an array that never changes in the browser has no rules. For a list that changes, see [two kinds of list](../concepts.md#two-kinds-of-list). In both kinds:

- Each row is one HTML element, or a component that writes one ([SS1300](diagnostics.md#ss1300)).
- Each row has a `key`, a string or number that is unique in the list ([SS1301](diagnostics.md#ss1301), [SS2040](diagnostics.md#ss2040)).
- `.filter()`, `.toSorted()`, `.toReversed()` and `.slice()` may come before `.map()`. `.sort()` and `.reverse()` change the array in place and are refused ([SS1102](diagnostics.md#ss1102)).

In a client list, whose array is state, a response or a store, also:

- Everything in the row must be able to run in the browser ([SS1310](diagnostics.md#ss1310)).
- A row may be a component with its own state. It may not use `$client` ([SS1311](diagnostics.md#ss1311)).
- A row cannot hold another `.map()` with elements in it, wherever its array comes from ([SS1312](diagnostics.md#ss1312)).

## Live props

When you pass state to a component, its prop follows. You write nothing for it.

```tsx
export function Total({ count }: { count: number }) {
  return <output>{count} in total</output>;
}

export function Adder() {
  let count = $state(0);
  return (
    <div>
      <button type="button" onClick={() => (count += 1)}>Add</button>
      <Total count={count} />
    </div>
  );
}
```

- The child cannot assign it ([SS1141](diagnostics.md#ss1141)). Use a live context or a store to send something up.
- A constant made from it needs `$derived` ([SS1105](diagnostics.md#ss1105)).
- A `$state` that starts from it takes the first value only.
- Its type must be plain data ([SS1131](diagnostics.md#ss1131)).

## `load`

Says when the script of a live component is fetched. Write it where you use the component:

```tsx
import { Clip } from "../components/clip";

export default function Film() {
  return (
    <main>
      <Clip load="visible" src="/film.mp4" />
    </main>
  );
}
```

| Value | The script is fetched |
| ----- | --------------------- |
| `"eager"`, the default | with the page |
| `"visible"` | when the component comes near the window |
| `"idle"` | when the browser has nothing else to do |
| `"interact"` | when the visitor first points at it, touches it or moves the focus into it |
| `{ media: "(min-width: 60rem)" }` | when the media query first matches |

- It is for live components and for elements with `use` ([SS1210](diagnostics.md#ss1210)). The component does not receive it as a prop.
- With `"interact"`, the action that starts the loading is not repeated. A first tap may do nothing. Do not use it where the first tap has to count.
- The distance for `"visible"` and the wait for `"idle"` are in the [config](config.md#load).

## Behaviours

For a library that builds its own elements, or for anything the compiler refuses, write the browser code by hand. A file whose name ends in `.client.ts` exports one function as its default:

**`src/components/ticker.client.ts`**

```ts
export default (root: HTMLElement, props: { interval: number }) => {
  const items = [...root.children] as HTMLElement[];
  let shown = 0;
  const timer = setInterval(() => {
    shown = (shown + 1) % items.length;
    items.forEach((item, index) => (item.hidden = index !== shown));
  }, props.interval);
  return () => clearInterval(timer);
};
```

Put it on an HTML element with `use`:

**`src/components/ticker.tsx`**

```tsx
import ticker from "./ticker.client";

export function Ticker({ lines }: { lines: string[] }) {
  return (
    <div use={ticker.with({ interval: 4000 })} load="visible">
      {lines.map((line) => <p>{line}</p>)}
    </div>
  );
}
```

- `use={ticker}` passes nothing. `use={ticker.with(props)}` passes props, which must be plain data. They are public, like captures.
- The function gets the element and the props. It may return a function that cleans up, which only development uses.
- Its code never runs at build time.
- `use` goes on an HTML element, not on a component, and not on the root of a live component ([SS1410](diagnostics.md#ss1410)).
- Make the element useful before the script starts, and do not build HTML from strings.
- To write the ending in the import, as in `"./ticker.client.ts"`, add `"allowImportingTsExtensions": true` and `"noEmit": true` to `tsconfig.json`.

## Pages

A file in `src/pages/` is a page. A name that starts with `_` is not.

| File | Address |
| ---- | ------- |
| `index.tsx` | `/` |
| `about.tsx` | `/about/` |
| `blog/index.tsx` | `/blog/` |
| `blog/[slug].tsx` | `/blog/<slug>/`, one page for each entry of `paths` |
| `docs/[...path].tsx` | `/docs/<a>/<b>/`, any depth |
| `404.tsx` | none. It becomes `404.html` |
| `sitemap.xml.ts` | `/sitemap.xml` |

A page exports a component as its default. It receives `params`, `props` and `url`. A page with brackets in its name must export `paths` ([SS2002](diagnostics.md#ss2002)), and no two entries may have the same params ([SS2003](diagnostics.md#ss2003)):

**`src/pages/blog/[slug].tsx`**

```tsx
import { Head, type PageProps } from "statosphere";

const posts = [{ slug: "hello", title: "Hello", text: "The first post." }];

export const paths = async () => posts.map((post) => ({ params: { slug: post.slug }, props: { post } }));

export default function Post({ props, url }: PageProps<typeof paths>) {
  return (
    <article>
      <Head>
        <title>{props.post.title}</title>
        <link rel="canonical" href={url.href} />
      </Head>
      <h1>{props.post.title}</h1>
      <p>{props.post.text}</p>
    </article>
  );
}
```

`props` is not written into the page, except for what browser code reads.

`_layout.tsx` wraps the pages of its folder and of the folders below. It receives `children`, `params` and `url`. The one in `src/pages/` writes the whole document ([SS2004](diagnostics.md#ss2004)).

A `.ts` file with another ending in its name writes a file that is not HTML. It exports a function that returns a string or a `Uint8Array`:

**`src/pages/sitemap.xml.ts`**

```ts
interface Input {
  routes: readonly { route: string; url: string; params: Record<string, string> }[];
  site: string;
}

export default function sitemap({ routes, site }: Input): string {
  const urls = routes.map(({ url }) => `<url><loc>${new URL(url, site).href}</loc></url>`);
  return `<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${urls.join("")}</urlset>`;
}
```

`routes` lists every page but the 404 page.

Import a stylesheet with `import "./card.css"`. Import an image or a font to get its address:

```tsx
import logo from "./logo.svg";

export function Logo() {
  return <img src={logo} alt="My shop" />;
}
```

Links are plain `<a href>`. An address that starts with `/` is checked by the build ([SS2010](diagnostics.md#ss2010)).

## `Head`

Puts tags into the `<head>` of the document, from any component.

```tsx
import { Head } from "statosphere";

export default function Contact() {
  return (
    <main>
      <Head>
        <title>Contact</title>
        <meta name="description" content="How to reach us." />
      </Head>
      <h1>Contact</h1>
    </main>
  );
}
```

- A later `<title>`, `<link rel="canonical">`, or `<meta>` with the same `name` or `property` replaces an earlier one. So a layout can set a title that a page overrides.
- All other tags are added.
- It works at build time only. Nothing in it can read state ([SS1030](diagnostics.md#ss1030)). To change the title in the browser, set `document.title`.

## `raw`

Inserts a string as HTML, without escaping it. Use it for HTML you made or trust, such as the output of a Markdown tool. Never use it for what a visitor typed.

```tsx
import { raw } from "statosphere";

export function Body({ html }: { html: string }) {
  return <div class="body">{raw(html)}</div>;
}
```

- It works at build time only ([SS1031](diagnostics.md#ss1031)).
- The default policy blocks a `<script>` inside it, because the build does not see it.

## `defineConfig`

Gives the config its types. See [Config](config.md).

## Types

| Type | Is |
| ---- | -- |
| `PageProps` | What a page receives. `PageProps<typeof paths>` takes the types of `params` and `props` from `paths` |
| `LayoutProps` | What a layout receives: `children`, `params` and `url` |
| `Children` | Anything that can stand between two tags. The type of a `children` prop |
| `Config` | The object that `defineConfig` takes |

```tsx
import type { Children } from "statosphere";

export function Card({ title, children }: { title: string; children: Children }) {
  return (
    <section class="card">
      <h2>{title}</h2>
      {children}
    </section>
  );
}
```

To add an event of your own to the types, declare it in a `.d.ts` file of the site:

**`src/events.d.ts`**

```ts
declare namespace JSX {
  interface HandlerEvents {
    onCartAdd: CustomEvent<{ id: string }>;
  }
}
```

The functions for tests are described in [Testing](../testing.md).
