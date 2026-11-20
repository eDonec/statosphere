# StatoSphere: specification

|              |                                                      |
| ------------ | ---------------------------------------------------- |
| Status       | Draft 0.1, design only, nothing implemented          |
| Date         | 2026-11-20                                           |
| Package      | `statosphere` (CLI binary: `stato`)                  |
| Runtime deps | `typescript`, `esbuild`. Both run at build time only |
| Browser deps | None                                                 |

**StatoSphere** is *stat* from static plus *stratosphere*, the second-lowest layer of the atmosphere. The output sits one thin layer above plain HTTP: files in a folder, with nothing fancy between the browser and the bytes.

> If it can run Doom, it can host your app.

You write JSX components with inline state and event handlers. `stato build` compiles them to plain HTML, plus small per-component scripts that ship only to the pages that render those components. There is no hydration, no virtual DOM and no runtime library. A page with no interactive component has no `<script>` tag.

Words such as **must**, **must not** and **may** are requirements on an implementation. Each rule the compiler enforces has a diagnostic code (`SS…`), listed in [section 20](#20-diagnostics).

## Contents

1. [Principles](#1-principles)
2. [Goals and non-goals](#2-goals-and-non-goals)
3. [Glossary](#3-glossary)
4. [At a glance](#4-at-a-glance)
5. [Project layout, config and CLI](#5-project-layout-config-and-cli)
6. [Pages and routing](#6-pages-and-routing)
7. [Components and the JSX dialect](#7-components-and-the-jsx-dialect)
8. [Reactivity](#8-reactivity)
9. [Events](#9-events)
10. [Lifecycle and load strategies](#10-lifecycle-and-load-strategies)
11. [Lists](#11-lists)
12. [Fetching data](#12-fetching-data)
13. [Shared state](#13-shared-state)
14. [Behaviours: the escape hatch](#14-behaviours-the-escape-hatch)
15. [Styles and assets](#15-styles-and-assets)
16. [The compiler](#16-the-compiler)
17. [Build output](#17-build-output)
18. [Dev server](#18-dev-server)
19. [Hosting and deploy](#19-hosting-and-deploy)
20. [Diagnostics](#20-diagnostics)
21. [Security](#21-security)
22. [Accessibility and no-JavaScript behaviour](#22-accessibility-and-no-javascript-behaviour)
23. [Testing](#23-testing)
24. [The framework's own repository](#24-the-frameworks-own-repository)
25. [Size and speed budgets](#25-size-and-speed-budgets)
26. [Milestones](#26-milestones)
27. [Prior art](#27-prior-art)
28. [Open questions](#28-open-questions)

---

## 1. Principles

Every design decision below follows from these. When two conflict, the lower number wins.

1. **The host is dumb.** The output works on a server that only returns the bytes of a file for a path. Headers, redirects, compression and rewrites improve it but are never required ([section 19](#19-hosting-and-deploy)).
2. **HTML first.** Every page is complete, readable HTML before any script runs. Scripts enhance markup that already exists.
3. **Pay only for what you use.** A feature costs bytes only in the components that use it, and a component costs bytes only on the pages that render it. Nothing is shared "just in case".
4. **No runtime.** There is no scheduler, no dependency tracker and no component tree in the browser. The compiler resolves dependencies at build time and writes direct DOM code.
5. **One transform.** The dev server and the build run the same compiler. Dev adds tooling around the output and never changes what the output does.
6. **The compiler refuses what it cannot compile well.** A clear build error is better than a silent fallback that ships a runtime. Error messages are part of the product.
7. **The HTML you write is the HTML that ships.** The compiler adds attributes, never elements, with one documented exception ([section 8.6](#86-text-bindings)).
8. **Plain browser APIs.** Observers, timers, `fetch` and storage are used directly. The framework wraps a browser API only where authors reliably get it wrong.

## 2. Goals and non-goals

### Goals

- Author content sites, documentation, marketing sites and light interactive pages in JSX and TypeScript.
- Output static files deployable to any object store or file server.
- Zero JavaScript on pages with no interactivity. A few hundred bytes for a typical interactive component.
- Fast dev loop: edit to visible change in under 300 ms.
- Byte-identical output for identical input.

### Non-goals

These are refused on purpose. Each one would need a runtime that every page pays for.

- Client-side routing. Every navigation is a document load.
- Request-time server rendering, streaming or server functions.
- Live components nested inside lists rendered in the browser ([section 11.2](#112-client-lists)).
- A global state library with selectors, middleware or time travel.
- Hydrating components from another framework.
- Image optimisation and a plugin ecosystem (not in version 1).

Applications that are mostly client state, such as editors and dashboards, are the wrong fit. Use a client framework for those.

## 3. Glossary

| Term             | Meaning                                                                                                    |
| ---------------- | ---------------------------------------------------------------------------------------------------------- |
| Static component | A component with no client code. Compiles to HTML only                                                     |
| Live component   | A component that uses state, a handler, `$effect`, `$client`, `$resource`, a live context or a store       |
| Root             | The single host element a live component returns. Carries `data-c`                                         |
| Instance         | One root in a page. Each instance has its own state                                                        |
| Rune             | A compiler keyword starting with `$`. It is a global the compiler rewrites and never a runtime function    |
| Client code      | Code that runs in the browser: handlers, reactive expressions, `$effect` and `$client` bodies              |
| Server code      | Everything else in a component. Runs once, at build time                                                   |
| Binding          | A JSX attribute or child expression that reads state. Re-evaluated in the browser when that state changes  |
| Derived constant | A `const` in a component body whose initialiser reads state                                                |
| Capture          | A build-time value that client code reads. Serialised into the HTML                                        |
| Marker           | An attribute the compiler adds so client code can find an element (`data-r`)                               |
| Flush            | Running the bindings and effects whose state changed                                                       |
| Attach           | Running a live component's client function on a root. Happens once per instance                            |
| Page entry       | The small script the build writes per page to import and attach that page's live components                |
| Chunk            | One built JavaScript file                                                                                  |
| Projection       | A filter, sort or slice over a build-time array, driven by state ([section 11.1](#111-projections))        |
| Client list      | A list whose source array is state, so rows are created in the browser ([section 11.2](#112-client-lists)) |
| Behaviour        | A hand-written client module attached to an element ([section 14](#14-behaviours-the-escape-hatch))        |

## 4. At a glance

Source:

```tsx
export function Counter({ start = 0, step = 1 }: { start?: number; step?: number }) {
  let count = $state(start);

  return (
    <div class="counter">
      <button aria-label="Decrease" onClick={() => (count -= step)}>-</button>
      <output>{count}</output>
      <button aria-label="Increase" onClick={() => (count += step)}>+</button>
    </div>
  );
}
```

Used on a page as `<Counter start={5} />`, the build writes this HTML:

```html
<div class="counter" data-c="c" data-p="[5,1]">
  <button aria-label="Decrease" data-r="c0">-</button>
  <output data-r="c1">5</output>
  <button aria-label="Increase" data-r="c2">+</button>
</div>
```

This chunk (shown unminified):

```js
export default (r) => {
  const [a, s] = JSON.parse(r.dataset.p);
  const q = (n) => r.querySelector(`[data-r=c${n}]`), o = q(1);
  let c = a;
  const u = () => { o.textContent = c; };
  q(0).addEventListener("click", () => { c -= s; u(); });
  q(2).addEventListener("click", () => { c += s; u(); });
};
```

And this page entry in `<head>`:

```html
<script type="module">
import c from "/_stato/counter-4f1a2b3c.js";
const m = (f, r) => { try { f(r); r.dataset.enhanced = ""; } catch (e) { reportError(e); } };
const M = { c };
for (const r of document.querySelectorAll("[data-c]")) m(M[r.dataset.c], r);
</script>
```

Nothing else ships. A page without `<Counter>` gets none of it.

## 5. Project layout, config and CLI

### 5.1 Layout

```
stato.config.ts
tsconfig.json
public/                 copied to the output unchanged
src/
  pages/                routes (section 6)
    _layout.tsx
    index.tsx
    404.tsx
    blog/[slug].tsx
    sitemap.xml.ts
  components/           by convention only
  stores/               by convention only
```

Only `src/pages/` and `public/` have meaning to the framework. Everything else is reached through imports.

### 5.2 `tsconfig.json`

```json
{
  "compilerOptions": {
    "jsx": "preserve",
    "jsxImportSource": "statosphere",
    "types": ["statosphere"],
    "module": "esnext",
    "moduleResolution": "bundler",
    "strict": true
  }
}
```

`types: ["statosphere"]` declares the runes as globals and the JSX element types. `strict` is required: the compiler reads types to decide what to serialise ([section 8.8](#88-captures)).

### 5.3 `stato.config.ts`

```ts
import { defineConfig } from "statosphere";

export default defineConfig({
  site: "https://example.com",
});
```

| Option           | Default       | Meaning                                                                                                       |
| ---------------- | ------------- | ------------------------------------------------------------------------------------------------------------- |
| `site`           | required      | Absolute origin. Used for canonical URLs, the sitemap and redirect stubs                                      |
| `base`           | `"/"`         | Path prefix when the site is served from a subfolder                                                          |
| `srcDir`         | `"src"`       |                                                                                                               |
| `outDir`         | `"dist"`      |                                                                                                               |
| `publicDir`      | `"public"`    |                                                                                                               |
| `assetsDir`      | `"_stato"`    | Folder inside `outDir` for hashed chunks, CSS and assets                                                      |
| `urls`           | `"directory"` | `"directory"` writes `about/index.html`; `"file"` writes `about.html` ([section 19.1](#191-host-levels))      |
| `scripts`        | `"modules"`   | `"modules"` or `"inline"` ([section 17.5](#175-inline-scripts-mode))                                          |
| `entry`          | `"inline"`    | `"inline"` or `"file"` ([section 17.3](#173-page-entry))                                                      |
| `css`            | `"split"`     | `"split"` or `"site"` ([section 15.1](#151-css))                                                              |
| `target`         | `"es2022"`    | Passed to esbuild                                                                                             |
| `csp`            | see 17.6      | Content Security Policy directives, or `false`                                                                |
| `budgets`        | see 25        | Byte limits that fail the build                                                                               |
| `redirects`      | `{}`          | Map of old path to new path or URL                                                                            |
| `links`          | `"error"`     | What to do about a broken internal link: `"error"`, `"warn"`, `"off"`                                         |
| `load`           | see 10.3      | `visibleMargin`, `idleTimeout`                                                                                |
| `speculation`    | `false`       | Emit Speculation Rules so supporting browsers prefetch same-site links                                        |
| `esbuildPlugins` | `[]`          | Extra esbuild plugins, for CSS preprocessing and asset loaders. They run after the StatoSphere plugin         |
| `deploy`         | none          | Deploy target ([section 19.4](#194-stato-deploy))                                                             |

The config file is loaded through the same esbuild pass as the site, so it may be TypeScript.

### 5.4 CLI

| Command                 | Does                                                                                                 |
| ----------------------- | ---------------------------------------------------------------------------------------------------- |
| `stato dev`             | Starts the dev server ([section 18](#18-dev-server))                                                 |
| `stato build`           | Writes `outDir`. Prints a size report per page. Exits non-zero on any error or exceeded budget       |
| `stato preview`         | Serves `outDir`. `--level 0`, `1` or `2` emulates a host level ([section 19.1](#191-host-levels))    |
| `stato check`           | Runs TypeScript diagnostics and the compiler's diagnostics without writing output                    |
| `stato explain <name>`  | Prints one component's server module, client module, markers and captures. Answers "what ships?"     |
| `stato deploy`          | Uploads `outDir` ([section 19.4](#194-stato-deploy))                                                 |

Common flags: `--config <path>`, `--port <n>`, `--host <addr>`, `--report json` (machine-readable build report).

## 6. Pages and routing

### 6.1 Files to routes

Routes come from files under `src/pages/`. A name starting with `_` is never a route.

| File                           | Route                         | Output (`urls: "directory"`)  |
| ------------------------------ | ----------------------------- | ----------------------------- |
| `index.tsx`                    | `/`                           | `index.html`                  |
| `about.tsx`                    | `/about/`                     | `about/index.html`            |
| `blog/index.tsx`               | `/blog/`                      | `blog/index.html`             |
| `blog/[slug].tsx`              | `/blog/<slug>/`               | `blog/<slug>/index.html`      |
| `docs/[...path].tsx`           | `/docs/<a>/<b>/…/`            | `docs/<a>/<b>/…/index.html`   |
| `404.tsx`                      | none                          | `404.html`                    |
| `sitemap.xml.ts`, `feed.xml.ts` | `/sitemap.xml`, `/feed.xml`  | the same path                 |

Two files that resolve to the same route are an error (`SS2001`).

### 6.2 Page modules

A page module default-exports a component. It receives `params`, `props` and `url`:

```tsx
export const paths = async () => {
  const posts = await loadPosts();
  return posts.map((post) => ({ params: { slug: post.slug }, props: { post } }));
};

export default function Post({ props }: PageProps<typeof paths>) {
  return <article>{props.post.title}</article>;
}
```

- A dynamic route (`[x]` or `[...x]`) must export `paths`. It returns every instance to build. A missing `paths` is `SS2002`; two entries with the same params are `SS2003`.
- `paths` runs once per build. `props` is passed by reference and is never serialised unless client code reads it.
- A catch-all param is a string with `/` separators.
- A param value must be a valid URL path segment; the build percent-encodes it in file names and links.

### 6.3 Layouts

`_layout.tsx` wraps every page in its folder and below. Layouts nest from the root down. The root layout renders the whole document:

```tsx
import { Head } from "statosphere";
import "./site.css";

export default function Root({ children, url }: LayoutProps) {
  return (
    <html lang="en">
      <head>
        <meta charset="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
      </head>
      <body>{children}</body>
    </html>
  );
}
```

The build writes `<!doctype html>` and injects into `<head>`, in this order: the CSP `<meta>`, hoisted `<Head>` content, stylesheet links, `modulepreload` links and the page entry. A root layout that renders no `<html>`, `<head>` or `<body>` is `SS2004`.

### 6.4 `<Head>`

Any component may contribute to the document head:

```tsx
<Head>
  <title>{post.title}</title>
  <meta name="description" content={post.summary} />
  <link rel="canonical" href={url.href} />
</Head>
```

Later contributions replace earlier ones with the same identity: `<title>`, `<meta>` by `name` or `property`, `<link rel="canonical">`. Everything else is appended in render order. `<Head>` is server-only and cannot contain bindings (`SS1030`).

### 6.5 Non-HTML routes

A `.ts` file whose name carries another extension default-exports a function returning a `string` or `Uint8Array`. It receives `{ routes, site }`, where `routes` lists every built page. This covers sitemaps, feeds and `robots.txt`.

### 6.6 Links and redirects

- Links are plain `<a href>`. There is no link component.
- With `links: "error"`, an internal `href` or `src` that starts with `/` and matches no route, public file or redirect fails the build (`SS2010`), naming the page and the attribute.
- With `urls: "file"`, the build rewrites internal page links in server-rendered `href` attributes to their `.html` form.
- `base` is prepended to internal URLs in server-rendered attributes and to every URL the build emits. URLs set by client code are not rewritten; pass the base in as a prop where one is needed.
- Each `redirects` entry writes a stub HTML file at the old path containing `<meta http-equiv="refresh">` and a canonical link, so redirects work on any host. The entry is also listed in the manifest for hosts that can send a real `301` ([section 19.3](#193-the-deploy-manifest)).

### 6.7 Languages

Version 1 has no built-in internationalisation. The supported pattern is a `[locale]` folder, `paths` returning one entry per language, and a build-time context ([section 13.1](#131-build-time-context)) carrying the strings.

## 7. Components and the JSX dialect

### 7.1 Components

A component is a function from props to JSX. It may be `async`. Components are used only through JSX; calling one as a plain function is unsupported, because the compiler threads a hidden render context through JSX calls.

A component is **live** when its body uses a rune that produces client code, or an `on*` handler, or `use` ([section 14](#14-behaviours-the-escape-hatch)). Otherwise it is **static** and leaves no trace in the browser.

A live component:

- **must** return exactly one host element as its root, on every return path (`SS1001`). Fragments, arrays, strings and another component as the root are refused, because the root is where the instance lives.
- **must not** be `async` if client code reads a value computed after an `await` that the compiler cannot capture (`SS1002`). Awaiting and then capturing a plain value is fine.
- may accept `children` and other JSX-valued props. These are rendered at build time and placed as opaque HTML. Client code cannot read them (`SS1003`).

### 7.2 Attribute names

Attributes use HTML's names in lowercase, not React's: `class`, `for`, `tabindex`, `playsinline`, `maxlength`. Writing `className` or `htmlFor` is `SS1010`, with the correct name in the message. `aria-*` and `data-*` are written as in HTML.

Event handlers are the exception: `on` followed by the event name in camel case (`onClick`, `onKeyDown`, `onPointerEnter`). The compiler lowercases the event name.

### 7.3 Attribute values

The same rules apply at build time and to bindings in the browser.

| Attribute kind                             | `true`           | `false`           | `null`, `undefined` | Other                         |
| ------------------------------------------ | ---------------- | ----------------- | ------------------- | ----------------------------- |
| HTML boolean (`hidden`, `disabled`, `open`…) | present        | absent            | absent              | present if truthy             |
| `aria-*`                                   | `"true"`         | `"false"`         | absent              | string                        |
| `data-*`                                   | present, empty   | absent            | absent              | string                        |
| Everything else                            | present, empty   | absent            | absent              | string                        |

- `class` accepts a string, an array (falsy entries dropped, nested arrays flattened) or an object of `name: boolean`.
- `style` accepts a string or an object. In the object form, keys are CSS property names as written in CSS, including custom properties: `style={{ "--progress": pct }}`.
- `key` is consumed by the compiler ([section 11](#11-lists)). `ref`, `use`, `load` and `mount` are reserved ([sections 8.5](#85-refs), [14](#14-behaviours-the-escape-hatch), [10.3](#103-load-strategies), [12.5](#125-mounted-branches)).

### 7.4 Children and escaping

- Strings and numbers are escaped (`&`, `<`, `>` in text; also `"` in attributes).
- `true`, `false`, `null` and `undefined` render nothing.
- Arrays render each item in order. Promises are awaited; siblings render concurrently and are written in source order.
- `raw(html)` from `statosphere` inserts a string without escaping. It is build-time only; client code cannot call it (`SS1031`).
- Void elements are written without a closing tag. Children on a void element are `SS1011`.

### 7.5 Reserved attributes

The compiler owns these names. Writing one by hand is `SS1012`.

| Attribute       | On                    | Holds                                                         |
| --------------- | --------------------- | ------------------------------------------------------------- |
| `data-c`        | root                  | Component id                                                  |
| `data-p`        | root                  | Instance captures, as JSON                                    |
| `data-l`        | root                  | Load strategy, when not eager                                 |
| `data-x`        | root                  | Ids of the live contexts this root provides                   |
| `data-r`        | any element           | Marker: component id plus a number                            |
| `data-i`        | marked element        | Loop index                                                    |
| `data-v`        | marked element        | Per-iteration captures                                        |
| `data-k`        | list row              | Row key                                                       |
| `data-d`        | `<script>` in root    | Data island                                                   |
| `data-t`        | `<template>` in root  | Row or branch template                                        |
| `data-enhanced` | root                  | Set by the page entry after a successful attach               |

`data-enhanced` may be read in CSS and in tests. It must not be written by hand.

### 7.6 Ids

`$id()` returns an id that is unique in the page and stable across builds (`s1`, `s2`, … in render order). Use it to wire `label for`, `aria-controls` and `aria-labelledby`. If client code reads it, it is captured like any build-time value.

## 8. Reactivity

### 8.1 The model

A component body runs **once, at build time**, with every state variable at its initial value. That produces the HTML.

In the browser, three things happen and nothing else:

1. Handlers, `$client` bodies and callbacks they create run and assign state.
2. After they finish, the **flush** re-evaluates only the bindings, derived constants and effects that read the assigned state.
3. Effects run.

The compiler knows statically which binding reads which state, so the flush is straight-line code. No dependency tracking happens in the browser.

### 8.2 `$state`

```tsx
let count = $state(0);
let open = $state(props.startOpen);
let rows = $state<Row[]>([]);
```

- Declared with `let`, at the top level of a component body. Anywhere else is `SS1100`.
- The initialiser runs at build time. If it is not a compile-time literal, its value is captured ([section 8.8](#88-captures)).
- Each instance has its own state.
- Assigning with `=`, `+=`, `++` and the other assignment operators triggers a flush. Assignment is allowed only in client code (`SS1101`).
- State is **replaced, never mutated**. `rows.push(x)` and `user.name = "x"` are `SS1102` with the fix in the message (`rows = [...rows, x]`).
- Assigning a value that is `Object.is`-equal to the current one does nothing.
- A component may declare at most 31 state variables (`SS1103`). The flush uses one bit per variable.
- State cannot be exported, returned or passed to a non-JSX function as a reference. Reading it passes its current value.

### 8.3 Derived constants

A `const` whose initialiser reads state is derived. There is no keyword:

```tsx
const remaining = max - count;
const label = open ? "Hide" : "Show";
```

It is evaluated at build time for the HTML, and re-evaluated in the browser before any binding that reads it. A derived constant that nothing in client code reads compiles to nothing.

Functions declared in the body that read or assign state are **client functions**. They may be called from bindings, handlers, effects and other client functions.

Top-level statements that are not declarations must not read state (`SS1104`): an `if (count > 3)` in the body would run once at build time and never again, which is never what the author means. Put the logic in a derived constant or an effect.

### 8.4 Bindings

Any JSX attribute value or child expression that reads state, a derived constant, a live context, a store or a resource is a binding. The compiler marks its element and adds one statement to the flush.

| Written                                  | Flush statement                                                    |
| ---------------------------------------- | ------------------------------------------------------------------ |
| `disabled={count <= min}`                | `el.disabled = c <= lo`                                            |
| `aria-pressed={on}`                      | `el.ariaPressed = on`                                              |
| `data-selected={i === at}`               | `el.toggleAttribute("data-selected", i === at)`                    |
| `class={["tab", active && "is-active"]}` | `el.className = …`                                                 |
| `style={{ "--progress": pct }}`          | `el.style.setProperty("--progress", pct)`                          |
| `value={query}` on a form control        | `el.value = q` (and see [8.9](#89-form-controls))                  |
| `{count}` as an only child               | `el.textContent = c`                                               |
| `{open && <Panel />}`                    | `el.hidden = !open` ([8.7](#87-conditional-rendering))             |

Bindings write the DOM directly and do not compare against the previous value.

### 8.5 Refs

```tsx
const video = $ref<HTMLVideoElement>();
const tabs = $ref.all<HTMLButtonElement>();

<video ref={video} />
{items.map((item) => <button ref={tabs}>{item.label}</button>)}
```

- `$ref<T>()` names one element. Using it on an element inside a loop is `SS1110`.
- `$ref.all<T>()` names every element it is placed on, as an array in document order.
- A ref is readable only in client code (`SS1111`). It compiles to one `querySelector` or `querySelectorAll` at attach.
- A ref placed on no element is `SS1112`.

### 8.6 Text bindings

- When the expression is the **only child** of its element, the flush sets that element's `textContent`.
- When it is mixed with other children, as in `<p>Clicked {count} times</p>`, the compiler wraps the value in `<span data-r>` and updates the span. The fixed text stays in the HTML and out of the script.

This is the one place the compiler adds an element. Comment anchors were rejected because proxies and HTML minifiers strip comments, which breaks principle 1. An author who needs exact markup writes the element themselves and gets the only-child case.

Text bindings set text only. There is no way to set HTML from client code.

### 8.7 Conditional rendering

`{cond && <X />}` and `{cond ? <A /> : <B />}`, where `cond` reads state:

- **Both branches are rendered at build time.** The inactive one gets `hidden`.
- The flush toggles `hidden`. No node is created or removed.
- Each branch must be one host element, or one component whose output is one host element (`SS1120`, reported at build render with the component name). The compiler adds `hidden` and the marker to that element.
- A branch that is text is a text binding.

Because both branches exist in the DOM, hidden content is still present in the HTML. Do not use this to hold content that should not ship.

The `hidden` attribute loses to any author `display` rule. Sites should carry `[hidden] { display: none !important; }`. The dev server warns when a toggled element is hidden but still displayed (`SS4003`).

Branches that are large, or that depend on fetched data, can mount from a `<template>` instead ([section 12.5](#125-mounted-branches)).

### 8.8 Captures

Client code may read four kinds of name:

1. State, derived constants, refs and client functions of its own component.
2. Module-scope names: imports and top-level declarations. These are **bundled** into the chunk.
3. Browser globals.
4. Build-time values: props, locals computed in the body, loop variables. These are **captured**.

A captured value is serialised into the HTML at build time and read back at attach.

| Capture                               | Written to                                                              |
| ------------------------------------- | ----------------------------------------------------------------------- |
| Instance values, small                | `data-p` on the root, a JSON array in capture order                     |
| Instance values over 2 KB in total    | A data island: `<script type="application/json" data-d>` inside the root |
| Loop index                            | `data-i` on the marked element                                          |
| Other per-iteration values            | `data-v` on the marked element                                          |
| Row data for a projection             | A data island, one entry per row ([section 11.1](#111-projections))     |

`data-v` holds the raw text when the capture is one `string`, the decimal form when it is one `number`, and a JSON array otherwise. The compiler reads the static type to choose.

Rules:

- **Only what is read is captured.** For `p.name` and `p.team`, only `name` and `team` are serialised. For a computed key such as `p[sortBy]`, the key's type must be a finite union of string literals; the compiler captures those fields. Anything wider is `SS1130`.
- **Values must be JSON-serialisable**: strings, finite numbers, booleans, `null`, arrays and plain objects. The compiler checks the static type (`SS1131`) and the build checks the actual value (`SS2020`). `undefined` in an object is dropped; `Date`, `Map`, class instances, functions and JSX are refused.
- **Captures are public.** They are in the page source. A capture whose value comes from `process.env` is `SS1132` unless the variable name starts with `PUBLIC_`. `stato build --report` and `stato explain` list every captured field.
- Assigning to a captured value from client code is `SS1133`. Make it state.
- Client code that references `process`, a `node:` module or a module that imports one fails with `SS1134`.

### 8.9 Form controls

`value` or `checked` bound to state on an `<input>`, `<select>` or `<textarea>` is a control binding:

```tsx
<input type="search" value={query} onInput={(e) => (query = e.currentTarget.value)} />
```

Browsers restore form values on back navigation and reload. So at attach, state bound to a control starts from **the control's current value**, not the build-time initial value. If it differs, the component flushes once. There is no two-way binding sugar in version 1.

### 8.10 `$effect`

```tsx
$effect(() => {
  if (inView && !paused) video.play();
  else video.pause();
});
```

- Runs once at attach, then after any flush in which state it reads changed.
- Its dependencies are the state, derived constants, contexts, stores and resources it reads lexically, including through client functions it calls. They are fixed at compile time; a read hidden behind a dynamic call is not tracked.
- It may return a function. That function runs before the next run of the same effect.
- It may assign state. That causes another flush pass. A hundred consecutive passes is `SS4002` in dev; production has no guard.
- Effects run after all bindings in the pass, in source order.

### 8.11 Flush timing

A flush happens at the end of each **run** of client code:

- when an event handler returns,
- when a `$client` body returns,
- when a callback created in client code and passed elsewhere returns (an observer callback, a timer, a promise continuation),
- before each `await` and at the end of an `async` function.

Several assignments in one run produce one flush. Client functions called directly do not flush on their own; the run that called them does.

Order inside a flush: derived constants, then bindings in document order, then effects in source order.

At attach, bindings are **not** run, because the HTML already shows the initial state. The exceptions are control bindings ([8.9](#89-form-controls)), persisted stores and live contexts, whose browser value may differ from the build-time one.

## 9. Events

### 9.1 Handlers

```tsx
<button onClick={() => (count += 1)}>Add</button>
<input onKeyDown={onKey} />
```

A handler is an inline function or the name of a client function. Any other expression is `SS1200`. Handlers exist only on host elements; passing one to a component is passing a prop, and the receiving component decides where it goes. A handler passed across a component boundary is `SS1201` in version 1, since the two components compile separately. Use a live context or a store.

`onClickCapture` (any event name plus `Capture`) listens in the capture phase.

### 9.2 What the compiler does for you

**Delegation.** When several elements of a component handle the same bubbling event, or the element is inside a loop, the compiler attaches one listener to the root and matches with `closest`. A single element gets a direct listener. Delegation must be unobservable: `e.currentTarget` is rewritten to the matched element, and a handler that calls `stopPropagation` or passes the event object elsewhere is attached directly.

**Events that do not bubble** are always attached directly: `focus`, `blur`, `mouseenter`, `mouseleave`, `pointerenter`, `pointerleave`, `load`, `error`, `scroll`, `scrollend`, `toggle`, `beforetoggle`, `invalid`, `cancel`, `close` and all media events.

**Events that already fired.** An image may have loaded before the script attached. For these events the compiler checks the element's state at attach and, if the event already happened, calls the handler once with an `Event` of that type whose `target` is the element:

| Event                           | Element          | Already fired when                         |
| ------------------------------- | ---------------- | ------------------------------------------ |
| `load`                          | `img`            | `complete && naturalWidth > 0`             |
| `error`                         | `img`            | `complete && naturalWidth === 0`           |
| `loadedmetadata`                | `video`, `audio` | `readyState >= 1`                          |
| `loadeddata`                    | `video`, `audio` | `readyState >= 2`                          |
| `canplay`                       | `video`, `audio` | `readyState >= 3`                          |

**Passive listeners.** `scroll`, `wheel`, `touchstart` and `touchmove` handlers are registered passive unless the handler body calls `preventDefault` or passes the event elsewhere.

### 9.3 Listeners outside the component

Listeners on `window`, `document` or any element the component did not render are written by hand in `$client` with `addEventListener`. The compiler does not wrap them.

## 10. Lifecycle and load strategies

A static page has a short life: the HTML arrives, each live component attaches once, and nothing unmounts, because every navigation loads a new document.

### 10.1 `$client`

```tsx
$client(() => {
  const io = new IntersectionObserver(([entry]) => (inView = entry.isIntersecting));
  io.observe(video);
  return () => io.disconnect();
});
```

- Runs once per instance, at attach, after refs resolve and before effects first run.
- May be `async`.
- May return a cleanup function. Cleanup runs only in dev, when hot reload replaces the instance. The production build removes a trailing `return` of a function literal.
- Several `$client` calls run in source order.

Observers, timers, `matchMedia` and `window` listeners are plain browser code inside `$client`.

### 10.2 Attach order

For one instance:

1. Read captures.
2. Initialise state. Control-bound state reads the DOM ([8.9](#89-form-controls)).
3. Resolve refs and markers.
4. Register listeners.
5. Run `$client` bodies.
6. Flush once if step 2 found a difference.
7. Run each effect once.
8. The page entry sets `data-enhanced` on the root.

Across instances, eager roots attach in document order. A parent therefore attaches before any live component inside it.

A component that throws during attach is reported with `reportError` and skipped. Other instances still attach.

`$dev` is a global boolean: `true` on the dev server, replaced by `false` and removed with its branch in a build.

### 10.3 Load strategies

`load` is written where a live component is used and decides when its chunk is fetched and attached:

```tsx
<AmbientVideo load="visible" src={src} />
```

| `load`                | The page entry                                                                                      |
| --------------------- | --------------------------------------------------------------------------------------------------- |
| `"eager"` (default)   | Imports the chunk statically and attaches as soon as the document is parsed                         |
| `"visible"`           | Observes the root; imports the chunk when it comes within `load.visibleMargin` (default `200px`)    |
| `"idle"`              | Imports in `requestIdleCallback`, or after `load.idleTimeout` (default 2000 ms) where unsupported   |
| `"interact"`          | Imports on the first `pointerenter`, `focusin` or `touchstart` on the root                          |
| `{ media: "(…)" }`    | Imports when the media query first matches                                                          |

- Module scripts run after parsing, so no component ever waits for `DOMContentLoaded`.
- `load` is evaluated at build time and may differ per usage. It is not passed to the component.
- `load` on a static component is `SS1210`.
- Only the strategies a page uses appear in its entry.
- `"interact"` does not replay the event that triggered the import. A first tap on a touch device can arrive before the chunk does. Use it for hover and keyboard paths, not where the first tap must count.
- A root that provides a live context to components on the page must be eager (`SS2030`).

### 10.4 Back/forward cache

A page restored from the back/forward cache keeps its DOM and its script state, so nothing re-runs. A component that needs to react listens for `pageshow` in `$client`.

### 10.5 Worked example

```tsx
export function AmbientVideo({ src, poster, label }: Props) {
  let inView = $state(false);
  let paused = $state(false);
  const video = $ref<HTMLVideoElement>();

  $client(() => {
    const io = new IntersectionObserver(([entry]) => (inView = entry.isIntersecting));
    io.observe(video);
    return () => io.disconnect();
  });

  $effect(() => {
    if (inView && !paused) video.play();
    else video.pause();
  });

  return (
    <figure>
      <video ref={video} src={src} poster={poster} muted loop playsinline />
      <button aria-label={label} aria-pressed={paused} onClick={() => (paused = !paused)} />
    </figure>
  );
}
```

Production chunk, unminified:

```js
export default (r) => {
  let v = false, p = false;
  const el = r.querySelector("[data-r=v0]"), b = r.querySelector("[data-r=v1]");
  const fx = () => { if (v && !p) el.play(); else el.pause(); };
  new IntersectionObserver(([e]) => { v = e.isIntersecting; fx(); }).observe(el);
  b.addEventListener("click", () => { p = !p; b.ariaPressed = p; fx(); });
  fx();
};
```

`src`, `poster` and `label` are read only at build time, so nothing is captured and the root has no `data-p`.

## 11. Lists

A `.map()` in JSX over a build-time array with no state involved is plain build-time rendering and has no rules. This section covers lists that change in the browser. There are two kinds, and they cost very different amounts.

### 11.1 Projections

A projection shows, hides and reorders rows that were all rendered at build time. No element is created in the browser.

```tsx
const shown = people
  .filter((p) => (team === "all" || p.team === team) && p.name.toLowerCase().includes(query))
  .toSorted((a, b) => (a[sortBy] < b[sortBy] ? -1 : a[sortBy] > b[sortBy] ? 1 : 0) * dir);

<output>{shown.length} of {people.length}</output>
<tbody>
  {shown.map((p) => (
    <tr key={p.id}>
      <td>{p.name}</td>
      <td>{p.team}</td>
    </tr>
  ))}
</tbody>
<p hidden={shown.length > 0}>No matches</p>
```

A projection is a build-time array followed by any chain of `.filter()`, `.toSorted()`, `.toReversed()` and `.slice()` whose arguments read state, ending in a `.map()` in JSX. `.sort()` and `.reverse()` mutate and are `SS1102`.

At build time:

- **Every source row is rendered.** Rows in the initial projection come first, in projected order. The rest follow with `hidden`.
- Each row root must be a host element with a `key` (`SS1300`, `SS1301`). Keys must be unique strings or numbers (`SS2040`).
- The fields that the filter and sort callbacks read are written to a data island, one entry per row, in the same order as the rows. Fields used only for rendering are not included.

In the browser, a flush that touches the projection:

1. Recomputes the projected order from the island.
2. Sets `hidden` on every row not in it.
3. Moves the rows that are in it into order, relative to the list's static siblings.

Other reads of the projection, such as `shown.length`, use the same recomputed array.

Row content is build-time only. A binding inside a projected row may read state and the row's index and captures, like any element in a loop.

Limits: every row ships in the HTML, and each flush touches every row. This is right for hundreds of rows and acceptable for a few thousand. Past that, the data belongs behind an API and a client list.

### 11.2 Client lists

A client list is a `.map()` whose source array **is state**, a resource value or a store field. Rows can appear in the browser, so the compiler emits a template.

```tsx
let products = $state<Product[]>(initial);

<ul>
  {products.map((p) => (
    <li key={p.id}>
      <img src={p.image} alt="" />
      <span>{p.name}</span>
      <data value={p.price}>{formatPrice(p.price)}</data>
    </li>
  ))}
</ul>
```

The compiler splits the row into:

- **A `<template data-t>`** in the HTML holding the row's static skeleton.
- **A fill function** in the chunk that sets only the parts that vary: `textContent`, attributes and properties.

Build output:

```html
<ul data-r="p0">
  <li data-k="p1"><img src="/img/lamp.jpg" alt=""><span>Lamp</span><data value="40">€40</data></li>
</ul>
<template data-t="p0"><li><img alt=""><span></span><data></data></li></template>
```

```js
const fill = (li, p) => {
  const [img, name, price] = li.children;
  li.dataset.k = p.id;
  img.src = safeUrl(p.image);
  name.textContent = p.name;
  price.value = p.price;
  price.textContent = formatPrice(p.price);
};
const list = () => reconcile(ul, products, (p) => p.id, tpl, fill);
```

Rules:

- Rows rendered at build time carry `data-k`, so the first assignment reuses them instead of rebuilding.
- `reconcile` reuses rows by key, clones the template for new keys, removes rows whose key is gone and moves only rows that are out of place, so a focused row keeps focus. It is one shared module, imported only by components with a client list.
- **Everything in the row must compile for the browser** (`SS1310`). Functions such as `formatPrice` are bundled through the import graph. A row may use static components; the compiler inlines them, provided they read no build-time context and are not `async`.
- **A live component inside a client-list row is `SS1311`.** This is the line the framework does not cross. Per-row interaction is state on the owning component, keyed by row: `let expanded = $state<string | null>(null)`.
- Handlers in a row are delegated to the list's parent. The row's item is found through its key.
- URL attributes filled in the browser pass through `safeUrl` ([section 21](#21-security)).
- The template is filled with properties and `textContent`. No markup is ever built from strings.

Assign a new array to change the list: `products = [...products, item]`.

### 11.3 Tabs: loops, markers and delegation

```tsx
export function Tabs({ items }: { items: Tab[] }) {
  let selected = $state(0);

  return (
    <div class="tabs">
      <div role="tablist">
        {items.map((item, i) => (
          <button
            role="tab"
            aria-selected={selected === i}
            tabindex={selected === i ? 0 : -1}
            onClick={() => (selected = i)}
          >
            {item.label}
          </button>
        ))}
      </div>
      {items.map((item, i) => (
        <section role="tabpanel" hidden={selected !== i}>{item.body}</section>
      ))}
    </div>
  );
}
```

```html
<div class="tabs" data-c="t">
  <div role="tablist">
    <button role="tab" aria-selected="true" tabindex="0" data-r="t0" data-i="0">One</button>
    <button role="tab" aria-selected="false" tabindex="-1" data-r="t0" data-i="1">Two</button>
  </div>
  <section role="tabpanel" data-r="t1">…</section>
  <section role="tabpanel" hidden data-r="t1">…</section>
</div>
```

```js
export default (r) => {
  let s = 0;
  const a = r.querySelectorAll("[data-r=t0]"), b = r.querySelectorAll("[data-r=t1]");
  const u = () => {
    a.forEach((e, i) => { e.ariaSelected = s === i; e.tabIndex = s === i ? 0 : -1; });
    b.forEach((e, i) => { e.hidden = s !== i; });
  };
  r.addEventListener("click", (e) => {
    const t = e.target.closest("[data-r=t0]");
    if (t) { s = +t.dataset.i; u(); }
  });
};
```

`items` is never read by client code, so nothing is captured.

## 12. Fetching data

### 12.1 At build time

A component may be `async`. Its data is baked into the HTML and nothing reaches the browser:

```tsx
export async function Products({ category }: Props) {
  const products = await loadProducts(category);
  return <ul>{products.map((p) => <li>{p.name}</li>)}</ul>;
}
```

This is the default. Rebuild when content changes. Fetch in the browser only for data that is per visitor or changes faster than the site is rebuilt.

The build caches nothing between runs. Identical concurrent `fetch` calls within one build are not deduplicated by the framework; share a promise at module scope.

### 12.2 In the browser, into existing bindings

Fetched data assigned to state updates bindings like any other assignment:

```tsx
let stock = $state(initialStock);

$client(async () => {
  stock = (await fetch(`/api/stock/${id}`).then((r) => r.json())).count;
});
```

The flush rules of [8.11](#811-flush-timing) apply: one flush before each `await` and one at the end.

### 12.3 In the browser, into a list

Assign the fetched array to state that feeds a client list ([11.2](#112-client-lists)). That is the whole mechanism.

### 12.4 `$resource`

Hand-written fetching gets three things wrong: loading state, error state, and a slow earlier request overwriting a newer one. `$resource` handles them.

```tsx
const products = $resource(
  ({ signal }) => fetch(`/api/products?c=${category}`, { signal }).then((r) => r.json() as Promise<Product[]>),
  { initial },
);

<section aria-busy={products.loading}>
  <button onClick={products.refresh}>Refresh</button>
  <p hidden={!products.error}>Could not load</p>
  <ul>{products.value.map((p) => <li key={p.id}>{p.name}</li>)}</ul>
</section>
```

| Member      | Type                                    | Notes                                                         |
| ----------- | --------------------------------------- | ------------------------------------------------------------- |
| `value`     | `T`, or `T \| undefined` without `initial` | The last successful result                                 |
| `loading`   | `boolean`                               | `false` at build time                                         |
| `error`     | `unknown`                               | The last failure, cleared on the next success                 |
| `refresh()` | `() => void`                            | Starts a request and aborts the one in flight                 |

- Options: `initial` (the build-time value) and `when: "attach" | "manual"` (default `"attach"`).
- If the fetcher reads state, the resource refreshes when that state changes.
- A request that is aborted, or that finishes after a newer one started, is ignored.
- It compiles to three state variables and one `AbortController`, inline in the component that uses it. It counts as three towards the limit of 31.
- A non-2xx response is not an error unless the fetcher throws.

### 12.5 Mounted branches

When a conditional branch is large or depends on fetched data, writing `mount` on the branch root moves it into a `<template>`:

```tsx
{status === "ready" && <ResultsPanel mount results={results} />}
```

The inactive branch is then absent from the DOM, and the flush clones or removes it. The same restrictions as client-list rows apply: the branch must compile for the browser, and it must contain no live component and no `children` (`SS1320`).

### 12.6 Where the API lives

A static host runs no code. The API is another origin with CORS, or a path on the same hostname routed elsewhere by the CDN. The default CSP allows `connect-src 'self'`; other origins are added in config.

## 13. Shared state

Three mechanisms, in order of cost. Check for a native answer first: an accordion with one open item is `<details name="group">` and needs no script.

### 13.1 Build-time context

```tsx
export const Site = $context<{ locale: string; strings: Strings }>();

<Site.Provider value={{ locale, strings }}>{children}</Site.Provider>

export function Footer() {
  const { strings } = $use(Site);
  return <footer>{strings.copyright}</footer>;
}
```

- `$context<T>(fallback?)` is declared at module scope.
- The value is passed down during the build render through the hidden render context. Nothing reaches the browser.
- `$use` with no provider above and no fallback fails the build with the component stack (`SS2050`).
- If client code reads a field of a context value, that field is captured like a prop.

### 13.2 Live context

For components that share state because one contains the other:

```tsx
export const Config = $context.live<{ size: Size; colour: Colour }>();

export function Configurator({ children }: { children: Children }) {
  let size = $state<Size>("m");
  let colour = $state<Colour>("black");

  return (
    <form>
      <Config.Provider value={{ size, colour }}>{children}</Config.Provider>
    </form>
  );
}

export function SizePicker() {
  const config = $use(Config);

  return (
    <fieldset>
      {SIZES.map((s) => (
        <button type="button" aria-pressed={config.size === s} onClick={() => (config.size = s)}>
          {s}
        </button>
      ))}
    </fieldset>
  );
}
```

- The context is declared live, so a consumer compiles without knowing its provider.
- The provider's `value` must be an object literal whose properties are state variables of the provider (`SS1400`).
- Consumers read fields as bindings and may assign them. An assignment flushes the provider and every consumer.
- At build time, consumers see the initial values through the render context.
- In the browser, the provider registers its fields on its root (marked with `data-x`), and each consumer finds the nearest provider with `closest` and subscribes. This is the one place the browser holds a subscription list, in a shared module of about 120 bytes imported only by components that use a live context.
- Providers attach before consumers, because eager roots attach in document order and a provider must be eager.
- A consumer with no provider at build time is `SS2050`.

### 13.3 Stores

For components with no common parent, such as a cart badge in the header and buttons in product cards:

```ts
export const cart = $store({ items: [] as CartItem[] }, { persist: "local" });
```

```tsx
<span hidden={cart.items.length === 0}>{cart.items.length}</span>
<button onClick={() => (cart.items = [...cart.items, item])}>Add</button>
```

- `$store(initial, options?)` is declared at module scope and exported. Components import it.
- Fields are read as bindings and assigned in client code. Fields are replaced, never mutated.
- An ES module is a singleton, so there is one store per page. The bundler puts it in a shared chunk, loaded only on pages with a consumer.
- At build time, a store has its initial value.

Options:

| Option    | Values                       | Effect                                                                                      |
| --------- | ---------------------------- | ------------------------------------------------------------------------------------------- |
| `persist` | `"local"`, `"session"`       | Read from storage at load, write on change, follow `storage` events from other tabs         |
| `key`     | string                       | Storage key. Defaults to the module path and export name                                    |
| `reflect` | `{ field: "data-attribute" }` | Mirror a field onto `<html>`, applied by a blocking inline script before first paint       |

Every navigation is a document load, so memory dies with the page. State that should outlive a page must be persisted.

The build cannot see the visitor's storage. A persisted store renders its initial value in the HTML and corrects it at attach, which can flash. Render a neutral initial state (a hidden badge). For values that affect styling, such as a theme, `reflect` removes the flash. Storage contents are untrusted input: a value that fails to parse falls back to the initial value.

### 13.4 Not provided

Selectors, derived stores, middleware and cross-component context rendered in the browser are out of scope ([section 2](#2-goals-and-non-goals)).

## 14. Behaviours: the escape hatch

For third-party widgets and anything the compiler refuses, write the client code by hand.

```ts
// carousel.client.ts
export default (root: HTMLElement, props: { interval: number }) => {
  const timer = setInterval(next, props.interval);
  return () => clearInterval(timer);
};
```

```tsx
import carousel from "./carousel.client.ts";

<div use={carousel.with({ interval: 4000 })} load="visible">…</div>
```

- A `.client.ts` file default-exports `(root, props) => void | (() => void)`. The returned cleanup is used in dev only.
- Imported from a component, it is a reference. Its code never runs at build time.
- `use={ref}` or `use={ref.with(props)}` goes on a host element. `props` must be JSON-serialisable and is written to `data-p`.
- The element becomes a root: it gets `data-c`, takes `load`, and receives `data-enhanced`.
- `use` on the root of a live component is `SS1410`.
- A behaviour must not write HTML strings. This is kept by lint guidance, not by the compiler.
- A behaviour's markup must be usable before it attaches ([section 22](#22-accessibility-and-no-javascript-behaviour)).

## 15. Styles and assets

### 15.1 CSS

StatoSphere has no styling system. Components import CSS files, and the build ships each file only where it is needed.

```tsx
import "./tabs.css";
```

- A CSS file imported by a module is needed on a page when a component from that module renders on that page, or when the module is that page or one of its layouts. A CSS file imported by a non-component module belongs to that module's importers.
- `css: "split"` (default): CSS imported by layouts is bundled into one file per layout chain. Each component module's CSS is its own hashed file, linked only on pages that render the component.
- `css: "site"`: one stylesheet for the whole site.
- **Order is global and deterministic.** All CSS files have one site-wide order (import order from the root layout down, ties broken by path), and every page links its subset in that order. The same two files never swap between pages. Use `@layer` for anything order-sensitive.
- esbuild bundles and minifies CSS and resolves `@import` and `url()`.
- Class names are not scoped. Scoping is the author's convention, or native `@scope`.
- Preprocessors and utility frameworks plug in through `esbuildPlugins`.

### 15.2 Assets

```tsx
import logo from "./logo.svg";

<img src={logo} alt="" />
```

- An imported image, font or other file resolves to its hashed URL under `assetsDir`. The same file yields the same URL in build-time and client code.
- `public/` is copied unchanged and referenced by absolute path. Public files are not hashed and get the short cache policy.
- No image resizing or format conversion in version 1.

## 16. The compiler

### 16.1 Shape

The compiler is one esbuild plugin. It handles `.tsx` files (and `.ts` files that declare a store or context) and produces one of two variants of each module:

| Variant | Runs       | Contains                                                                                 |
| ------- | ---------- | ---------------------------------------------------------------------------------------- |
| Server  | Node, at build | Components as functions returning HTML strings, with markers and captures written in |
| Client  | Browser    | One exported attach function per live component, plus the module-scope names they use    |

Parsing, analysis and printing use the TypeScript compiler API. Types are required for capture narrowing, serialisability checks, attribute encoding and recognising stores and contexts across modules, so the compiler holds a full `Program`.

### 16.2 Pipeline

For each component module:

1. **Parse** with TypeScript.
2. **Find components**: exported or local functions that return JSX.
3. **Classify** every statement and expression of each component body as server or client ([8.1](#81-the-model) to [8.3](#83-derived-constants)). Build the dependency graph: which bindings, derived constants and effects read which state.
4. **Resolve captures** and their projections ([8.8](#88-captures)).
5. **Assign markers** to elements that carry a binding, a handler, a ref or a list.
6. **Plan the flush**: one bit per state variable, one group per binding or effect with its dependency mask. Groups with identical masks merge. A component with one group has no mask.
7. **Plan events**: delegation, direct listeners, already-fired checks, passive flags.
8. **Emit the server variant.**
9. **Emit the client variant.**
10. **Report diagnostics** with file, line, column, code, message and a suggested fix.

### 16.3 Server variant

- JSX compiles to string concatenation with escaping calls. There is no JSX runtime function per element.
- A value that is already HTML is a branded object, so strings are escaped exactly once.
- Each component takes a hidden second parameter, the render context. It carries context values, the id counter, and what the page has used: live components and their load strategies, CSS modules, and `<Head>` content.
- `$state(x)` becomes `x`. Handlers, `$client` and `$effect` are removed. `$ref` becomes nothing.
- Bindings evaluate once with initial state.
- Captures are validated and serialised here. JSON placed in an attribute is attribute-escaped; JSON in a data island has `<` written as `<`.
- Imports used only by removed client code are pruned.

### 16.4 Client variant

- The component function is replaced by an attach function with the signature `(root) => void`. In dev it returns a dispose function.
- Module-scope declarations and imports are kept; esbuild removes what the attach functions do not use. Imports used only by server code are pruned first. A side-effect import (`import "./x"`) in a component module is server-only.
- State variables become locals. Assignments set the dirty bit; run boundaries call the flush.
- Element lookups use `querySelector` on the root with the marker.
- **Ownership.** A lookup must match only elements this instance rendered. When a component has `children` or JSX-valued props, a nested instance of the same component can sit inside its root. In that case the emitted lookup also checks that the element's nearest `[data-c]` ancestor is this root. Components without slots skip the check.
- Framework helpers are imported from internal modules only where used ([section 25](#25-size-and-speed-budgets)).

### 16.5 Component ids and markers

- In a build, each live component gets a short id made of letters only (`a`…`z`, `aa`…), assigned by sorting components by module path and export name. A marker is the id followed by a decimal number, so ids and markers cannot be confused.
- In dev, the id is the component name and a short path hash, and markers read `Counter.1`.
- An element has at most one marker. All of its bindings, handlers and refs share it.
- Marker numbers follow source order.

### 16.6 Determinism

The same sources, config and dependency versions must produce byte-identical output. No timestamps, no random ids, no dependence on file-system order or on render concurrency. Ids from `$id()` follow document order, not completion order.

### 16.7 Source maps

Dev serves source maps for client chunks. Handler, effect and `$client` bodies keep their original positions, so breakpoints set in the `.tsx` file work. Generated glue maps to the component's declaration. Builds emit no source maps unless `--sourcemap` is passed.

## 17. Build output

### 17.1 Steps

1. Load config. Discover routes.
2. Create the TypeScript program.
3. Bundle the **server graph** with esbuild (platform `node`, packages external) through the compiler plugin.
4. Bundle the **client graph** with esbuild (ESM, splitting, minified, platform `browser`). There is one entry per live component, behaviour and store reachable from any page. Steps 3 and 4 run in parallel.
5. Run every `paths` function. Render every page with the server bundle. Each render returns the HTML plus what the page used.
6. For each page, write the entry, preloads, stylesheet links and CSP into the head.
7. Check links, budgets and reserved names.
8. Write `outDir`: pages, the chunks and CSS that at least one page references, assets, `public/`, redirect stubs and the manifest.
9. Print the report.

Any error in any step fails the build and writes nothing.

### 17.2 Directory

```
dist/
  index.html
  about/index.html
  blog/first-post/index.html
  404.html
  sitemap.xml
  stato-manifest.json
  _stato/
    counter-4f1a2b3c.js
    tabs-91bc77de.js
    reconcile-aa10f3e2.js       shared helper, only if some page uses a client list
    site-77de0b1a.css
    tabs-0c3d9e4f.css
    logo-5e6f7a8b.svg
```

Everything under `_stato/` has a content hash in its name and never changes once written.

### 17.3 Page entry

The entry is generated per page from what that page rendered.

- **No live component, no behaviour:** no entry and no `<script>`.
- **Eager components:** static imports and one pass over `[data-c]:not([data-l])` in document order ([section 4](#4-at-a-glance)).
- **Lazy strategies:** only the code for the strategies present. For example, with one `visible` component:

```html
<script type="module">
const m = (f, r) => { try { f(r); r.dataset.enhanced = ""; } catch (e) { reportError(e); } };
const io = new IntersectionObserver((es) => es.forEach((e) => {
  if (!e.isIntersecting) return;
  io.unobserve(e.target);
  import("/_stato/ambient_video-1a2b3c4d.js").then((x) => m(x.default, e.target));
}), { rootMargin: "200px" });
document.querySelectorAll("[data-l=visible]").forEach((r) => io.observe(r));
</script>
```

- `entry: "inline"` puts the entry in the HTML. `entry: "file"` writes it to `_stato/entry-<hash>.js`, shared by pages with the same component set, and allows a CSP with no script hashes.
- The entry sits in `<head>`. Module scripts are deferred, so it does not block parsing.
- The build adds `<link rel="modulepreload">` for chunks an eager chunk imports statically, so the browser does not discover them one round trip at a time. Lazy chunks are not preloaded.

### 17.4 Stylesheets

Each page gets `<link rel="stylesheet">` tags for its CSS subset in the global order ([15.1](#151-css)).

### 17.5 Inline scripts mode

`scripts: "inline"` bundles each page's client code into the page itself as one classic inline script, with no imports.

- No script requests at all. The page works from `file://` and on a host that serves the wrong MIME type for `.js`.
- Lazy strategies still delay attaching, though the code is already present.
- Pages repeat shared code, so this suits small sites, single documents and hostile hosts. It is not the default.

### 17.6 Content Security Policy

The default policy, written as `<meta http-equiv="Content-Security-Policy">` at the top of `<head>`:

```
default-src 'self'; script-src 'self' 'sha256-…'; style-src 'self'; img-src 'self' data:;
connect-src 'self'; base-uri 'none'; form-action 'self'; object-src 'none'
```

- A bucket cannot issue a nonce per response. The build knows every inline script it wrote, so it adds a `sha256` hash for each.
- Config directives are merged over the defaults. `csp: false` writes no policy.
- A `<meta>` policy cannot carry `frame-ancestors`, `sandbox` or reporting. The same policy is written to the manifest for hosts that can send it as a header.
- An inline `<script>` or `<style>` written by the author is hashed too. Inline `style` attributes need `style-src-attr` to be opened in config; the build warns when a page uses them under the default policy (`SS3010`).

### 17.7 Report

`stato build` prints, per page: HTML bytes, script bytes (raw and gzip), the chunks referenced, and the captures written. `--report json` writes the same data for CI.

## 18. Dev server

### 18.1 Architecture

- One process, built on `node:http`.
- Two esbuild contexts (server graph and client graph) kept warm and rebuilt incrementally, with output held in memory.
- An incremental TypeScript program for the compiler's type queries. The dev server does **not** report type errors; `stato check` and the editor do.
- A page request renders that page with the current server bundle. `paths` results are cached until a file they depend on changes.
- Updates are pushed over Server-Sent Events at `/_stato/events`. No WebSocket, no extra dependency.
- The dev client, about 200 lines, is served at `/_stato/dev.js` and loaded only in dev.

### 18.2 What differs from a build

The transform is the same. These are the only differences:

| Dev                                                  | Build                              |
| ---------------------------------------------------- | ---------------------------------- |
| Readable component ids and markers                   | Short ids                          |
| Unminified chunks with source maps                   | Minified, no maps                  |
| Attach functions return a dispose function           | Cleanup removed                    |
| `$dev` is `true`; dev checks are present             | `$dev` branches removed            |
| Entry is a served file that includes the dev client  | Inline or hashed entry             |
| No CSP hashes; a permissive dev policy               | Hashed policy                      |
| Budgets are reported, not enforced                   | Budgets fail the build             |

`stato preview` serves a real build, for checking anything on the right-hand side.

### 18.3 Hot reload

The dev client keeps the last server HTML it received for the page. Updates are computed against **that**, not against the live DOM, which scripts have changed.

| Change                               | Event       | The dev client                                                                                                   |
| ------------------------------------ | ----------- | ---------------------------------------------------------------------------------------------------------------- |
| Build-time markup or data            | `html`      | Fetches the page, diffs old server HTML against new, applies only the differences                                |
| Client code of a component           | `component` | Disposes each instance, restores its root to the server HTML, imports the new chunk, attaches again              |
| Both, in one component               | both        | Applies `html` first, then `component`                                                                           |
| CSS                                  | `css`       | Swaps the stylesheet's URL                                                                                       |
| Config, routes, a layout's document  | `reload`    | Reloads the page                                                                                                 |
| Compile or render error              | `error`     | Shows an overlay with the code, message, code frame and fix. Cleared by the next good build                      |

Rules for the `html` diff:

- A live root whose server HTML did not change is left alone, with its state.
- A live root whose server HTML changed is disposed, replaced and attached fresh.
- Everything else is patched in place: same tag, sync attributes and recurse; different tag, replace.

State is reset when a component's client code changes. Keeping state across such edits is a later improvement ([section 28](#28-open-questions)).

### 18.4 Dev checks

These run only in dev and are reported in the console and overlay:

| Code     | Check                                                                                                       |
| -------- | ----------------------------------------------------------------------------------------------------------- |
| `SS4001` | A binding's value computed in the browser from initial state differs from the server HTML                   |
| `SS4002` | An effect loop: 100 flush passes in one run                                                                 |
| `SS4003` | An element toggled with `hidden` is still displayed                                                         |
| `SS4004` | A marker or data island the chunk expects is missing from the DOM                                           |
| `SS4005` | A client-list key is duplicated or missing at run time                                                      |
| `SS4006` | A `$resource` fetcher ignored its `signal`                                                                  |

`SS4001` catches reactive expressions that are not pure functions of state and captures, such as one that reads the clock or the visitor's locale.

### 18.5 Dev conveniences

- `?nojs` on any URL serves the page with no scripts, to check the no-JavaScript experience.
- `?explain` shows each live root's component, bytes, captures and load strategy as an overlay.

## 19. Hosting and deploy

### 19.1 Host levels

| Level | The host can                                                         | What StatoSphere uses it for                                    |
| ----- | -------------------------------------------------------------------- | --------------------------------------------------------------- |
| 0     | Return a file's bytes for its exact path, with a MIME type by extension | Everything, with `urls: "file"`                              |
| 1     | Also serve `index.html` for a folder path                            | Clean URLs (`urls: "directory"`, the default)                   |
| 2     | Also set headers, send redirects, serve a custom 404, compress       | Long caching, real `301`s, header CSP, smaller transfers        |

**The site must be fully functional at level 1, and at level 0 with `urls: "file"`.** Level 2 only improves it. A host that cannot even label `.js` as JavaScript is covered by `scripts: "inline"`.

CI serves the example site from `python3 -m http.server` and `busybox httpd` and runs the browser tests against both. That is the Doom test.

### 19.2 What a good host should send

| Files                 | `Cache-Control`                          |
| --------------------- | ---------------------------------------- |
| `_stato/**`           | `public, max-age=31536000, immutable`    |
| HTML and other routes | `no-cache`                               |
| `public/**`           | `public, max-age=3600`                   |

JavaScript must be served as `text/javascript`, or module scripts will not run.

### 19.3 The deploy manifest

`stato-manifest.json` describes the output so any tool can deploy it correctly:

```json
{
  "version": 1,
  "files": {
    "index.html": { "type": "text/html; charset=utf-8", "cache": "no-cache", "csp": "default-src 'self'; …" },
    "_stato/tabs-91bc77de.js": { "type": "text/javascript", "cache": "public, max-age=31536000, immutable" }
  },
  "redirects": [{ "from": "/old/", "to": "/new/", "status": 301 }],
  "notFound": "404.html"
}
```

The manifest must not be served publicly; `stato deploy` skips it.

### 19.4 `stato deploy`

```ts
deploy: { target: "s3", bucket: "my-site", endpoint: "https://…", prefix: "" }
```

- Uploads with the content type and cache policy from the manifest.
- **Assets first, HTML last**, so no page ever points at a chunk that is not there yet.
- **Never deletes hashed files during a deploy.** Browsers holding an older page still request them. `--prune <days>` removes hashed files unreferenced for that long.
- Shells out to the AWS CLI; no SDK is bundled. The `endpoint` option covers S3-compatible stores.
- `--dry-run` prints the plan.

Hosts that read `_headers` and `_redirects` files are covered by `stato build --emit headers,redirects`.

### 19.5 What a bucket cannot do

- Run an API ([12.6](#126-where-the-api-lives)).
- Refresh build-time data. That needs a rebuild, triggered by a schedule or a webhook.
- Choose a language from `Accept-Language`. Serve the default at `/` and the rest under a prefix.
- Compress on the fly. A CDN in front does this.

## 20. Diagnostics

Every diagnostic has a code, a one-line message, the source location and a suggested fix. Codes are stable. `1xxx` are compile errors, `2xxx` build errors found while rendering, `3xxx` warnings and `4xxx` dev run-time checks ([18.4](#184-dev-checks)).

| Code     | Meaning                                                                                   |
| -------- | ----------------------------------------------------------------------------------------- |
| `SS1001` | A live component does not return exactly one host element on every path                   |
| `SS1002` | Client code reads a value computed after `await` that cannot be captured                  |
| `SS1003` | Client code reads `children` or a JSX-valued prop                                         |
| `SS1010` | React attribute name (`className`, `htmlFor`); use the HTML name                          |
| `SS1011` | Children on a void element                                                                |
| `SS1012` | A reserved `data-*` attribute written by hand                                             |
| `SS1030` | A binding inside `<Head>`                                                                 |
| `SS1031` | `raw()` called from client code                                                           |
| `SS1100` | `$state` not declared with `let` at the top level of a component                          |
| `SS1101` | State assigned in server code                                                             |
| `SS1102` | State mutated in place                                                                    |
| `SS1103` | More than 31 state variables in one component                                             |
| `SS1104` | A top-level statement reads state                                                         |
| `SS1110` | `$ref` used inside a loop; use `$ref.all`                                                 |
| `SS1111` | A ref read in server code                                                                 |
| `SS1112` | A ref that is placed on no element                                                        |
| `SS1120` | A conditional branch is not a single host element                                         |
| `SS1130` | A computed key on a capture whose type is not a finite union of string literals           |
| `SS1131` | A capture whose type is not JSON-serialisable                                             |
| `SS1132` | A capture derived from a non-`PUBLIC_` environment variable                               |
| `SS1133` | Client code assigns to a build-time value                                                 |
| `SS1134` | Client code reaches `process` or a Node module                                            |
| `SS1200` | A handler that is neither an inline function nor a client function                        |
| `SS1201` | A handler passed as a prop to another component                                           |
| `SS1210` | `load` on a static component                                                              |
| `SS1300` | A projection or client-list row is not a host element                                     |
| `SS1301` | A projection or client-list row has no `key`                                              |
| `SS1310` | A client-list row uses something that cannot run in the browser                           |
| `SS1311` | A live component inside a client-list row                                                 |
| `SS1320` | A mounted branch contains a live component or `children`                                  |
| `SS1400` | A live context value is not an object literal of the provider's state                     |
| `SS1410` | `use` on the root of a live component                                                     |
| `SS2001` | Two page files resolve to the same route                                                  |
| `SS2002` | A dynamic route without `paths`                                                           |
| `SS2003` | `paths` returned the same params twice                                                    |
| `SS2004` | The root layout does not render `<html>`, `<head>` and `<body>`                           |
| `SS2010` | A broken internal link                                                                    |
| `SS2020` | A captured value is not JSON-serialisable at build time                                   |
| `SS2030` | A live context provider with a lazy `load`                                                |
| `SS2040` | Duplicate or invalid keys in a list                                                       |
| `SS2050` | `$use` with no provider and no fallback                                                   |
| `SS2060` | A budget is exceeded                                                                      |
| `SS3010` | Inline `style` attributes under a policy that blocks them                                 |
| `SS3020` | A capture over 10 KB in one instance                                                      |
| `SS3030` | A projection with more than 2000 rows                                                     |

Example of the expected quality:

```
SS1102  src/components/cart.tsx:14:5

  14 |     items.push(item);
     |     ^^^^^^^^^^^^^^^^
  State is replaced, never mutated. `push` changes the array in place,
  so nothing would update.

  Fix:  items = [...items, item];
```

## 21. Security

- **Escaping.** All text and attribute values are escaped at build time. `raw()` is the only bypass and is build-time only.
- **No HTML from strings in the browser.** Generated client code sets `textContent`, properties and attributes, and clones templates. It never assigns `innerHTML` or calls `insertAdjacentHTML`. A test over the compiler's output enforces this.
- **URL attributes.** A non-constant value written to `href`, `src`, `action`, `formaction` or `poster`, at build time or in the browser, passes through `safeUrl`. It allows `http:`, `https:`, `mailto:`, `tel:`, relative URLs and fragments, plus `data:image/` and `blob:` on media `src`. Anything else becomes `#`.
- **Captures are public** and minimised by construction ([8.8](#88-captures)). The compiler refuses to serialise more than it can prove is read.
- **Secrets.** Client code cannot reach `process.env`. A capture tainted by a non-`PUBLIC_` variable is refused. The check follows direct assignments in the component body; it is a guard against accidents, not a proof.
- **Data islands** escape `<` so a value cannot close the script element.
- **CSP** is on by default, with hashes instead of `'unsafe-inline'` ([17.6](#176-content-security-policy)).
- **Storage** contents are parsed defensively and fall back to the initial value.
- **Dev server** binds to `localhost` by default and serves only the project.

## 22. Accessibility and no-JavaScript behaviour

- The build-time HTML is the baseline experience. With scripts blocked or failed, every page shows its initial state with all content readable.
- Controls that do nothing without script should be hidden until the root has `data-enhanced`:

  ```css
  .counter:not([data-enhanced]) button { display: none; }
  ```

- Collapsed states should also key on `[data-enhanced]`, so content is expanded when the script never arrives.
- Prefer native elements, which work with no script: `<details>` (with `name` for exclusive groups), `<dialog>`, `popover`, form validation, scroll snap.
- The compiler does not add ARIA. Authors write `role`, `aria-*` and `tabindex`, and bindings keep them in sync.
- `hidden` removes an inactive branch from the accessibility tree.
- `reconcile` preserves focus on rows that survive.
- `$id()` gives stable ids for label and description wiring.
- `stato dev` offers `?nojs` to test all of this.

## 23. Testing

### 23.1 For sites

`statosphere/test` works with `node:test` or any runner:

```ts
import { render, attach } from "statosphere/test";

const { html, live, captures } = await render(<Counter start={5} />);
```

- `render` returns the HTML, the live components used and the captures written.
- `attach(element, Component)` runs the compiled client function on a DOM element. The DOM comes from the test's environment (a browser, or a DOM library the project chooses).
- `statosphere/register` is a Node module hook that compiles `.tsx` on import, so tests need no bundler.

### 23.2 For the framework

- **Fixtures.** Each compiler feature has a folder with `input.tsx` and expected `server.js`, `client.js` and `page.html`. A flag regenerates them; review catches regressions.
- **Diagnostics.** Every code in [section 20](#20-diagnostics) has at least one fixture that triggers it and one near miss that does not.
- **Size.** The reference components have byte ceilings ([section 25](#25-size-and-speed-budgets)).
- **Invariants over all output:** a page with no live component has no `<script>`; no generated chunk contains `innerHTML`; output is byte-identical across two builds; no reserved attribute appears without its owner.
- **Browser tests** drive the example site in real browsers, including with scripts disabled, on both reference hosts ([19.1](#191-host-levels)).
- **Parity.** The same interaction script runs against `stato dev` and `stato preview` and must leave the same DOM.

## 24. The framework's own repository

```
src/
  cli/             command parsing, one file per command
  config/          defineConfig, defaults, validation
  compiler/
    analyse/       classification, dependency graph, captures
    emit-server/
    emit-client/
    diagnostics/   one file per code: message, fix, docs link
  render/          HTML string helpers, escaping, render context, Head
  router/          route discovery, paths, redirects
  build/           the two esbuild builds, page finalising, CSP, report, manifest
  dev/             HTTP server, events, dev client, overlay
  client/          the internal helpers: reconcile, safe-url, context, store
  deploy/
  test/            the public test helpers
  types/           runes.d.ts, jsx.d.ts
fixtures/
examples/
  site/            the reference site used by browser tests
docs/
```

Rules:

- **Dependencies:** `esbuild` and a peer dependency on `typescript`. Nothing else at run time. Development may add a browser test driver and nothing more; tests use `node:test`.
- **Node 22 or later.**
- Every module in `src/client/` has no top-level side effects and no module-level mutable state except the one `WeakMap` in `context`. The package declares `sideEffects: false`. A lint rule enforces this, because tree shaking depends on it.
- `jsx.d.ts` (element and attribute types) is generated by a script from web platform data and checked in.
- Public entry points: `statosphere` (`defineConfig`, `Head`, `raw`, types), `statosphere/test`, `statosphere/register`. The compiler's API is internal until 1.0.

## 25. Size and speed budgets

### 25.1 Framework ceilings

These are tests in the framework's repository. Sizes are minified, before compression.

| Artefact                                        | Ceiling    |
| ----------------------------------------------- | ---------- |
| Scripts on a page with no live component        | 0 bytes    |
| Page entry, one eager component                 | 200 bytes  |
| Page entry, all five strategies in use          | 900 bytes  |
| `Counter` chunk ([section 4](#4-at-a-glance))   | 300 bytes  |
| `Tabs` chunk ([11.3](#113-tabs-loops-markers-and-delegation)) | 450 bytes |
| `AmbientVideo` chunk ([10.5](#105-worked-example)) | 350 bytes |
| Sortable, filterable table chunk                | 1200 bytes |
| `reconcile` helper                              | 400 bytes  |
| `safeUrl` helper                                | 150 bytes  |
| Live context helper                             | 150 bytes  |
| Store helper, without and with `persist`        | 250, 500 bytes |
| `$resource`, inline cost per use                | 350 bytes  |

These figures are design targets. Milestone 1 measures the first three and corrects the rest of the table.

### 25.2 Site budgets

`budgets` in config fails the build with `SS2060` when exceeded. Sizes are gzip.

| Key         | Default  | Applies to                                  |
| ----------- | -------- | ------------------------------------------- |
| `component` | 2 KB     | Any one component chunk                     |
| `pageJs`    | 15 KB    | All script a page loads eagerly             |
| `pageHtml`  | 150 KB   | Any one HTML file                           |
| `captures`  | 20 KB    | All captures and data islands on one page   |

### 25.3 Speed targets

On a 200-component, 500-page site on a current laptop:

| Measure                                   | Target        |
| ----------------------------------------- | ------------- |
| Dev server cold start to first page       | under 3 s     |
| Edit to updated browser, 95th percentile  | under 300 ms  |
| Full build                                | under 20 s    |
| Render, per page                          | under 5 ms    |

The TypeScript program is the expected bottleneck for the first two ([section 28](#28-open-questions)).

## 26. Milestones

Estimates are for one person and are rough. Each milestone ends with its exit test passing in CI.

| #  | Scope                                                                                                             | Weeks | Exit test                                                                                   |
| -- | ----------------------------------------------------------------------------------------------------------------- | ----- | ------------------------------------------------------------------------------------------- |
| M0 | CLI skeleton, config, routing, layouts, `<Head>`, string JSX, static build, CSS and assets, link check            | 3     | A static multi-page site builds, has no `<script>` and passes on both reference hosts       |
| M1 | Compiler core: `$state`, derived constants, bindings, handlers, captures, markers, page entry, diagnostics 10xx to 11xx | 5 | `Counter` and `Tabs` work in browsers and meet their ceilings                               |
| M2 | Dev server: incremental builds, events, HTML diff, component swap, overlay, source maps, dev checks               | 3     | Parity test passes; edits hold the 300 ms target on the example site                        |
| M3 | `$ref`, `$effect`, `$client`, load strategies, event rules ([section 9](#9-events)), behaviours, `stato explain`  | 3     | `AmbientVideo` and one ported hand-written behaviour work with every strategy               |
| M4 | Projections, data islands, capture narrowing by type, control bindings                                            | 3     | The table example filters, sorts and paginates under its ceiling                            |
| M5 | Client lists, `reconcile`, `safeUrl`, `$resource`, mounted branches                                               | 5     | A product list refetches, reorders with focus kept, and survives hostile API data           |
| M6 | Build-time context, live context, stores with `persist` and `reflect`                                             | 3     | A configurator and a persisted cart work across pages with no flash on the theme            |
| M7 | CSP, manifest, `stato deploy`, redirect stubs, `urls: "file"`, `scripts: "inline"`, budgets, report               | 3     | The example site deploys to a bucket and runs at host levels 0, 1 and 2                     |
| M8 | Test helpers, docs, error-message review, performance pass                                                        | 3     | A new user builds and deploys the tutorial site from the docs alone                         |

Total: about 31 weeks to 1.0. M0 to M3, about 14 weeks, is the first version worth showing: static sites with self-contained interactive components.

The order is chosen so each milestone tests the riskiest unproven idea next. M1 answers whether the compiler approach holds at all; if `Counter` and `Tabs` cannot meet their ceilings with readable diagnostics, the design is revisited before anything else is built.

## 27. Prior art

| Project                     | Shares                                                    | Differs                                                                                  |
| --------------------------- | --------------------------------------------------------- | ---------------------------------------------------------------------------------------- |
| Astro                       | Static output, zero script by default, load strategies    | Its islands hydrate a component from another framework, with that framework's runtime    |
| Svelte 5                    | Rune syntax, assignment as update, compile-time reactivity | Hydrates, re-creates structure in the browser, and ships a runtime                      |
| Marko                       | Compiling components so only reactive parts reach the browser | Supports request-time rendering and a broader client model                           |
| Qwik                        | Avoiding hydration                                        | Serialises closures and application state, and needs a loader on every page              |
| Stimulus, GitHub Catalyst   | Attaching behaviour to server HTML through attributes     | Hand-written controllers, no JSX, no compile-time dependency analysis                    |
| Alpine                      | Small, HTML-first                                         | Evaluates expressions at run time and ships its runtime to every page                    |
| Eleventy                    | Static files, any host                                    | A template engine with no reactivity model                                               |

StatoSphere's position: JSX authoring with a Svelte-like state syntax, compiled to per-component DOM code with no shared runtime, for sites whose structure is known at build time. The restriction to build-time structure is what makes the compiler small.

## 28. Open questions

1. **Binary name.** `statosphere` was unpublished on npm on 2026-11-20. `stato` is taken by an unrelated package (state management, last published 2022). The binary can still be called `stato`, since a binary name is set by the `statosphere` package, but `npx stato` would run the other package. Docs must say `npx statosphere`, or the binary is renamed.
2. **Implicit derived constants.** A plain `const` that reads state is reactive ([8.3](#83-derived-constants)). It reads well, but a reader cannot tell derived from static at a glance. The alternative is an explicit `$derived`.
3. **The text wrapper.** [8.6](#86-text-bindings) adds a `<span>` for mixed text. It can affect `:first-child` and flex layouts. Whether to offer comment anchors as an opt-in for hosts known not to strip them.
4. **Parser speed.** TypeScript's compiler API keeps the dependency list at two but may miss the 300 ms target on large projects. The fallback is a faster parser for syntax with TypeScript used only for the type queries, at the cost of a third dependency.
5. **State across hot reload.** The compiler knows each state variable's name and type, so keeping state when a component's client code changes is possible. Not in M2.
6. **Replay for `load="interact"`.** Replaying the first click risks double activation of native behaviour (links, form submits, checkboxes). Left out until there is a safe rule.
7. **Handlers across components** (`SS1201`). Passing a callback to a child is natural in JSX. Supporting it needs either cross-module compilation or a tiny event contract between roots.
8. **Per-row state in client lists.** Component-level state keyed by row is workable but verbose for cases like inline editing.
9. **CSS strategy default.** `split` can mean many small stylesheet requests on a component-heavy page. Whether to merge files under a size threshold.
10. **Images.** No resizing or format conversion in version 1. This is the most likely first request from real sites.
11. **Internationalisation.** Whether the `[locale]` pattern is enough or routing needs to know about languages (alternate links, per-locale 404s).
12. **Reserved attribute prefix.** `data-c`, `data-r` and the others are short but could collide with a site's own attributes. `SS1012` reports the collision; a configurable prefix would avoid it.
