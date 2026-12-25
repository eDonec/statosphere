# Hosting

The output of `stato build` is a folder of files. Nothing runs on the server. Almost any web host will do.

## What a host has to do

| Level | The host can | What you get |
| ----- | ------------ | ------------ |
| 0 | Return a file for its exact path, with the right type for its ending | Everything works, with [`urls: "file"`](#urls) |
| 1 | Also return `index.html` for a folder such as `/about/` | Everything works with the default settings |
| 2 | Also send headers and redirects, show your 404 page, compress | The same site, faster on the second visit |

A site is complete at level 1. Level 2 improves it. `stato preview --level 0`, `1` or `2` lets you try your site on each.

Whatever the level, `.js` files must be sent with a JavaScript type: `text/javascript`, or the older `application/javascript`. Browsers do not run a module script with a type such as `text/plain`.

## `urls`

By default `src/pages/about.tsx` becomes `about/index.html`, and its address is `/about/`. The host has to return `about/index.html` for that address. Most do.

If yours does not, set `urls: "file"`:

```ts
import { defineConfig } from "statosphere";

export default defineConfig({ site: "https://example.com", urls: "file" });
```

The page is then `about.html` and its address `/about.html`. You still write `<a href="/about/">`. The build changes the links in the HTML to `/about.html`, and the link to the home page to `/index.html`. It does not change an address that your code sets in the browser.

Try it with `stato preview --level 0`.

## A site in a subfolder

For an address such as `https://example.com/docs/`, set [`base`](reference/config.md#base) to `"/docs/"`. The build puts it in front of all links and file addresses. Then upload the contents of `dist` to the folder `docs` of the host. The output has no folder `docs` of its own.

`stato preview` serves `dist` at the root of its address. A site with a `base` therefore does not find its files there. Preview it before you set `base`, or put a copy of `dist` in a folder with that name and serve the folder above it.

## What to upload, and in which order

Upload everything in `dist` except `stato-manifest.json`.

1. **Upload `_stato` first.** It holds the scripts, stylesheets and imported images.
2. **Then the HTML and the rest.** In this order, no visitor gets a page that asks for a file that is not there yet.
3. **Then delete the HTML files of pages you removed**, so that they stop being served.
4. **Leave old files in `_stato`.** Visitors with an older page open still ask for them. Each name holds a hash of the content, so old and new files never clash. Clear out very old ones now and then if you like.

A host where you drop a whole folder does this for you, usually by switching to the new version all at once.

## Cache headers

| Files | `Cache-Control` |
| ----- | --------------- |
| `_stato/` | `public, max-age=31536000, immutable` |
| HTML pages, and files such as `sitemap.xml` that a page file writes | `no-cache` |
| Files from `public/` | `public, max-age=3600` |

A file in `_stato` never changes under its name, so a browser may keep it for a year. A page keeps its name when its content changes, so the browser has to ask each time. `no-cache` means "ask first", not "do not store".

If your host cannot set headers, the site still works. Repeat visits are a little slower.

## The manifest

`dist/stato-manifest.json` lists what a good host should send. It is for a script or tool that uploads:

```json
{
  "version": 1,
  "files": {
    "index.html": {
      "type": "text/html; charset=utf-8",
      "cache": "no-cache",
      "csp": "default-src 'self'; …"
    },
    "_stato/counter-4F1A2B3C.js": {
      "type": "text/javascript; charset=utf-8",
      "cache": "public, max-age=31536000, immutable"
    }
  },
  "redirects": [{ "from": "/about-us/", "to": "/about/", "status": 301 }],
  "notFound": "404.html"
}
```

- `files` has every file to upload, with its type and its `Cache-Control`. Pages also have the content security policy to send as a header.
- `redirects` has your redirects, with `base` applied.
- `notFound` is there when the site has a 404 page.

Do not upload it. It helps nobody but a person who wants a list of all your files.

## Hosts that read `_headers` and `_redirects`

Some static hosts read these two files from the root of the upload. The build writes them when you ask:

```sh
npx statosphere build --emit headers,redirects
```

- `headers` writes `_headers`, with the cache headers and policies of the manifest.
- `redirects` writes `_redirects`. The HTML pages for redirects are then **not** written, because some of these hosts would serve the page and skip the redirect. Use it only on a host that reads the file.

Both expect the site at the root of the host.

## Buckets

A storage bucket, such as Amazon S3, returns an object for its exact name. Its plain address is level 0: it does not know that `/about/` means `about/index.html`. You have three ways out:

- switch on the bucket's website feature, with `index.html` as index document and `404.html` as error document,
- put a CDN in front, with a rule that adds `index.html` to a path that ends in `/`,
- set `urls: "file"`.

With the AWS command line, an upload in the right order is:

```sh
aws s3 sync dist/_stato s3://my-bucket/_stato --cache-control "public, max-age=31536000, immutable"
aws s3 sync dist s3://my-bucket --exclude "_stato/*" --exclude "stato-manifest.json" --cache-control "no-cache"
```

To delete pages you removed, run the second line again with `--delete`. It leaves `_stato` alone, because that folder is excluded.

After the upload, check the type of a script. The names of your files are in `dist/_stato`:

```sh
curl -I https://example.com/_stato/counter-4F1A2B3C.js
```

`Content-Type` must be `text/javascript` or `application/javascript`. The tool guesses it from settings of your computer, which are sometimes wrong. If so, upload the scripts again with `--content-type text/javascript`.

### What a bucket cannot do

- **Run code.** An API has to live somewhere else: on another address, or on a path that your CDN sends to another server. For another address, allow it in the [policy](#content-security-policy).
- **Refresh data.** What was read at build time stays as it was. Build and upload again, by hand, on a schedule or when your content system calls.
- **Pick a language** from the browser's settings. Serve one language at `/` and the others under a prefix.
- **Compress.** A CDN in front does that.
- **Send your security policy as a header.** The policy inside the pages still works.

## Redirects

Each entry of [`redirects`](reference/config.md#redirects) becomes a small HTML page that sends the visitor on. It works everywhere. A host that can send a real redirect, with status 301, is better for search engines. Take the list from the manifest, or use `--emit redirects`.

## The 404 page

`src/pages/404.tsx` becomes `404.html`. Many hosts show it for an unknown address by themselves. Others have a setting for it. With `stato preview`, use `--level 2` to see it.

## Content security policy

Every page carries a policy that allows scripts, styles and requests from your own site only. It limits what an attacker can do with a hole in the page. When something of yours is blocked, the browser console names the directive. Add the source in the config:

```ts
import { defineConfig } from "statosphere";

export default defineConfig({
  site: "https://example.com",
  csp: { "connect-src": "'self' https://api.example.com" },
});
```

- Common ones are `connect-src` for requests, `img-src` for images, `script-src` for scripts of other sites and `frame-src` for embedded videos.
- The build adds a hash for each script inside a page, yours included. It does not see a script inside [`raw()`](reference/runes.md#raw), so the browser blocks that one.
- The development server uses the same list of sources, so a blocked address shows up before you upload.
- A policy inside a page cannot hold `frame-ancestors`, `sandbox` or reporting. If you set those, they are only in the manifest and in `_headers`, and need a host that sends them.
- `csp: false` turns the policy off.

If your host already sends a policy of its own, a page has to satisfy both.

All defaults are in the [config reference](reference/config.md#csp).

## A host that gets JavaScript wrong

If the host sends `.js` files with the wrong type and you cannot change it, put the scripts inside the pages:

```ts
import { defineConfig } from "statosphere";

export default defineConfig({ site: "https://example.com", scripts: "inline" });
```

No script file is written. Each page holds what it needs. Such a page also starts its components when it is opened straight from the disk, although its links to other pages need a host.

## Checking an upload

1. Open the home page and one page below it.
2. Use something interactive.
3. Open the browser console. It should be empty.
4. Open an address that does not exist.
5. Reload a page that is not the home page.
