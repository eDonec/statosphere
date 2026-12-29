# Hosting

What a host must do, files for hosts, uploading, redirects, the security policy, and script size.

`npx statosphere build` writes `dist/`. It is plain files, and any static host serves it.

## Host levels

| Level | The host | You need |
| --- | --- | --- |
| 0 | Returns a file for its exact path, such as a plain bucket | `urls: "file"` |
| 1 | Also `index.html` for a folder | Nothing |
| 2 | Also sends headers, real redirects and the 404 page | Nothing |

`npx statosphere preview --level 0`, `1` or `2` serves `dist/` as such a host would. Level 2 is the one that shows your 404 page, and it sends the headers and redirects of your config itself, with or without `_headers` and `_redirects`.

`.js` files must be sent as `text/javascript`. Where that cannot be changed, set `scripts: "inline"`.

## Uploading

1. Upload `dist/_stato/` first, with `Cache-Control: public, max-age=31536000, immutable`.
2. Then the rest, with `no-cache`, but not `stato-manifest.json`.
3. Then delete the pages that are gone. Leave old files in `_stato/`, because open pages still ask for them.

`dist/stato-manifest.json` lists every file with its type, its cache header and its policy, and the redirects, for a tool that uploads. `--emit headers,redirects` writes `_headers` and `_redirects` for hosts that read these files. Redirect pages are then not written. `_headers` holds the cache header and the policy of every page, `_redirects` a line `/movies/ /films/ 301` for each redirect. Both are for a site at the root of its host.

A site in a folder of a host sets `base: "/docs/"`, and the content of `dist/` goes into that folder.

## Redirects

`redirects: { "/movies/": "/films/" }` writes a small page at the old address that leads on. It works on every host. An old path that is a page of the site is an error.

## Pages ready before the click

`speculation: true` lets a browser fetch a page when the visitor is about to follow a link to it. `speculation: "prerender"` lets it draw the page too, hidden. Chromium does this, once the mouse has rested on the link for a moment. Other browsers open the page as usual.

The scripts of such a page run though the visitor may never open it. So with `"prerender"`:

- A link that signs out, buys or counts something gets `rel="nofollow"`, or its path stands in `speculation: { mode: "prerender", except: ["/logout/", "/go/*"] }`. Links with `download` or to a place on the same page are left out by themselves.
- `$effect`, `$client`, timers and `load="idle"` do not wait for the visitor. `load="visible"` does. Code that is meant for a visitor waits like this:

```tsx
export function Visits() {
  $client(() => {
    const count = () => void fetch("/api/visits", { method: "POST" });
    if ("prerendering" in document && document.prerendering) document.addEventListener("prerenderingchange", count, { once: true });
    else count();
  });
  return <p>Welcome</p>;
}
```

- A persisted store shows its latest value when the page opens. A value that your own script read from storage or a cookie does not: read it again at `prerenderingchange`.

## Security policy

Each page carries this policy, with a hash added for each inline script and style:

```text
default-src 'self'; script-src 'self'; style-src 'self'; style-src-attr 'unsafe-inline'; img-src 'self' data:;
connect-src 'self'; base-uri 'none'; form-action 'self'; object-src 'none'
```

When the browser reports something as blocked, add its source:

```ts
import { defineConfig } from "statosphere";

export default defineConfig({
  site: "https://example.com",
  csp: {
    "connect-src": "'self' https://api.example.com",
    "frame-src": "https://player.example.com",
  },
});
```

- A directive you give replaces the default one, so keep `'self'` in it.
- An inline `<script>` you write in JSX gets a hash too. One in `raw()` is blocked.
- For structured data write `<script type="application/ld+json">{JSON.stringify(data).replaceAll("<", "\\u003c")}</script>`.
- `frame-ancestors` works only as a header, so only from the manifest or `_headers`.
- An address given to `href` or `src` that could run script, such as `javascript:`, is removed.

## Size

`build` prints for each page its HTML, its script, the files and the data it holds. `--report json` prints the same as one JSON document on standard output:

```sh
npx statosphere build --report json > report.json
```

A page has `url`, `file`, `htmlBytes`, `htmlGzipBytes`, `scriptBytes`, `scriptGzipBytes`, `chunks` and `captures`. `scriptGzipBytes` compresses the start scripts as one text, so what the browser fetches, file by file, is more. `budgets` has the largest value for each budget. `SS2060` warns about one over its limit: make the component smaller, load it later, or raise the limit in `budgets`.

To make a script smaller:

- `npx statosphere explain <Component>` shows what ships and which data the page holds.
- Move work to the build: compute in the component body or in the page.
- Large data imported by client code ships whole. Pass the fields that are needed as props.
- Give what is far down the page `load="visible"`.
- A disclosure is `<details>`, and one that closes the others `<details name="group">`. Neither needs a script.

## What a static host cannot do

It runs no code and refreshes no data. An API lives at another address (`connect-src`), and new data needs a new build.
