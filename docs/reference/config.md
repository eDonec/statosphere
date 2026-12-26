# Config

`stato.config.ts` in the project folder holds the config. Its default export is an object. `defineConfig` returns the object as it is and gives your editor the types.

```ts
import { defineConfig } from "statosphere";

export default defineConfig({
  site: "https://example.com",
  redirects: { "/about-us/": "/about/" },
  budgets: { pageJs: 4096 },
});
```

`site` is required, except in a config with [`library`](#library). An option that does not exist, or a value that is not allowed, is an error that names the option. The file is TypeScript and may import other files and packages. Paths are relative to the folder of the config file.

| Option | Default | |
| ------ | ------- | - |
| [`site`](#site) | required | The address of the site |
| [`base`](#base) | `"/"` | The path the site lives under |
| [`srcDir`](#srcdir-outdir-publicdir) | `"src"` | Your source. Pages are in `pages` inside it |
| [`outDir`](#srcdir-outdir-publicdir) | `"dist"` | Where the build writes |
| [`publicDir`](#srcdir-outdir-publicdir) | `"public"` | Files copied as they are |
| [`assetsDir`](#assetsdir) | `"_stato"` | The folder in the output for scripts, stylesheets and imported files |
| [`urls`](#urls) | `"directory"` | `about/index.html` or `about.html` |
| [`links`](#links) | `"error"` | What a broken internal link does |
| [`redirects`](#redirects) | `{}` | Old paths and where they lead |
| [`css`](#css) | `"split"` | One stylesheet for each part or one for the site |
| [`scripts`](#scripts) | `"modules"` | Script files, or everything inside the page |
| [`entry`](#entry) | `"inline"` | Where the script that starts a page's components goes |
| [`load`](#load) | see below | Two numbers for components that load late |
| [`speculation`](#speculation) | `false` | Let browsers fetch linked pages early |
| [`csp`](#csp) | see below | The content security policy |
| [`budgets`](#budgets) | see below | Size limits that fail the build |
| [`target`](#target) | `"es2022"` | The JavaScript version of the scripts |
| [`esbuildPlugins`](#esbuildplugins) | `[]` | Extra esbuild plugins |
| [`workers`](#workers) | `"auto"` | How many threads render pages |
| [`library`](#library) | none | Builds a package of components instead of a site |

## `site`

The address of the site with its scheme, such as `"https://example.com"`. It must be an `http:` or `https:` URL. It is used where a full address is needed: the `url` a page receives, a sitemap and redirects. It does not matter for `stato dev` and `stato preview`.

A path in it has no effect. For a site in a subfolder, set `base`.

## `base`

The path under which the site is served, when that is not the root of the host. For `https://example.com/docs/` write:

```ts
import { defineConfig } from "statosphere";

export default defineConfig({ site: "https://example.com", base: "/docs/" });
```

It must start with `/` and hold no space, `?`, `#`, `\` or `*`.

In your source, keep writing links from the root of the site, such as `<a href="/about/">`. The build puts `base` in front of them. It does not change an address that your code sets in the browser. Pass the base to that component as a prop.

## `srcDir`, `outDir`, `publicDir`

Folders, as strings. The build replaces `outDir` as a whole. It is therefore refused when it is the project folder or a folder above it, or when it is or holds `srcDir`, `publicDir` or the config file.

A file in `publicDir` with the same path as a file the build writes is an error ([SS2005](diagnostics.md#ss2005)).

## `assetsDir`

A folder inside `outDir`. It must be a relative path with no `..` in it, and not empty. The development server uses the same path for its own files.

## `urls`

| Value | `src/pages/about.tsx` becomes | Its address |
| ----- | ----------------------------- | ----------- |
| `"directory"` | `about/index.html` | `/about/` |
| `"file"` | `about.html` | `/about.html` |

Use `"file"` for a host that does not return `index.html` for a folder. Write your links in the first form in both cases. The build changes them. See [Hosting](../hosting.md#urls).

## `links`

What the build does with an `href` or `src` that starts with `/` and leads to nothing the build writes: `"error"` stops the build ([SS2010](diagnostics.md#ss2010)), `"warn"` prints it and goes on, `"off"` does not look.

The part after `#` is not checked. Links to other sites are not checked.

## `redirects`

An object of old paths and new addresses.

```ts
import { defineConfig } from "statosphere";

export default defineConfig({
  site: "https://example.com",
  redirects: {
    "/about-us/": "/about/",
    "/shop/": "https://shop.example.com/",
  },
});
```

- The old path starts with `/`. It has no query, no fragment and no pattern such as `*` or `:id`. It is one path.
- The new address is a path that starts with `/`, or an `http:` or `https:` URL.
- An old path that is also a page or another file of the site is an error. So are two old paths that are the same path, and a redirect that leads back to itself.

The build writes a small HTML page at the old path that sends the visitor on, so this works on every host. A better host can send a real redirect. See [Hosting](../hosting.md#redirects).

## `css`

| Value | Result |
| ----- | ------ |
| `"split"` | One stylesheet for the layouts, and one for each component file that imports CSS. A page links only those it needs |
| `"site"` | One stylesheet for the whole site |

With `"split"`, the CSS of the layouts always comes before that of the components. Where the order matters to you, use `@layer`.

## `scripts`

| Value | Result |
| ----- | ------ |
| `"modules"` | Scripts are files that pages share |
| `"inline"` | Each page holds all its script. No script file is written |

`"inline"` is for single documents and for hosts that serve `.js` files with a wrong type. Pages repeat what they share. It cannot be used with `entry: "file"`.

## `entry`

Each page with live components has a very small script that starts them. With `"inline"` it is in the page. With `"file"` it is a file, shared by pages with the same components. The content security policy then needs no hash for it.

## `load`

An object with one or both of these. They are for components with a [`load`](runes.md#load) attribute.

| Key | Default | Meaning |
| --- | ------- | ------- |
| `visibleMargin` | `"200px"` | For `load="visible"`: how far outside the window a component counts as visible. One to four lengths in `px` or `%`, such as `"10% 0px"` |
| `idleTimeout` | `2000` | For `load="idle"`: how long to wait, in milliseconds, in browsers that cannot report idle time. A whole number of at least 0 |

## `speculation`

`true` adds a rule to each page that lets browsers that support it fetch a linked page of the site before the click. It is written by the build only, not in development.

## `csp`

The content security policy tells browsers what a page may load. By default each page has this one:

| Directive | Default |
| --------- | ------- |
| `default-src` | `'self'` |
| `script-src` | `'self'` |
| `style-src` | `'self'` |
| `style-src-attr` | `'unsafe-inline'` |
| `img-src` | `'self' data:` |
| `connect-src` | `'self'` |
| `base-uri` | `'none'` |
| `form-action` | `'self'` |
| `object-src` | `'none'` |

The build adds a hash for each script and `<style>` that is written inside the page.

What you give is merged over the defaults. A string replaces a directive, `false` removes it:

```ts
import { defineConfig } from "statosphere";

export default defineConfig({
  site: "https://example.com",
  csp: {
    "connect-src": "'self' https://api.example.com",
    "img-src": "'self' data: https://images.example.com",
  },
});
```

- Names are in lower case. Sources are separated by spaces, with no `;` or `,`.
- `'unsafe-inline'` is refused in `default-src`, `script-src`, `script-src-elem` and `script-src-attr`, because browsers ignore it beside a hash.
- `csp: false` writes no policy.
- If you remove `style-src-attr` or take `'unsafe-inline'` out of it, pages with a `style` attribute give the warning [SS3010](diagnostics.md#ss3010).

See [Hosting](../hosting.md#content-security-policy) for what a policy inside a page cannot do.

## `budgets`

Limits in bytes, after gzip. A value over its limit stops the build ([SS2060](diagnostics.md#ss2060)). A key you leave out keeps its default. Each must be a whole number of at least 0.

| Key | Default | Applies to |
| --- | ------- | ---------- |
| `component` | `2048` | The script of any one component |
| `pageJs` | `15360` | All script a page loads at once |
| `pageHtml` | `153600` | Any one HTML file |
| `captures` | `20480` | All data one page holds for its scripts |

## `target`

A string that is passed to esbuild as its `target`, such as `"es2022"` or `"safari17"`. It changes the syntax of the scripts. It adds no missing browser features.

## `esbuildPlugins`

An array of [esbuild plugins](https://esbuild.github.io/plugins/), for example to process CSS. They run after StatoSphere's own plugin, in builds and in development. [Tailwind CSS](../tailwind.md) is an example.

## `workers`

The most threads a build uses to render pages: a whole number of at least 1, or `"auto"`, which is one for each processor less one. The number never changes the output.

## `library`

Builds components that a program renders, instead of a site. [Libraries](../libraries.md) is the guide.

```ts
export default defineConfig({
  library: { entries: { index: "src/index.ts" } },
});
```

`entries` maps the name of each output module to its source file: this one writes `dist/index.js`. `package.json` beside the config must have a `name`.

`mount: true` also writes the scripts that [an editor](../libraries.md#an-editor) needs to show the components. No published page loads them. The default is `false`.

A library has no pages, so these are errors beside it: `site`, `base`, `srcDir`, `urls`, `entry`, `redirects`, `links`, `speculation`, `csp`, `publicDir`, `workers`, `scripts: "inline"`, and every budget but `component`. `assetsDir` must be a folder of its own, because it is the one folder you serve.
