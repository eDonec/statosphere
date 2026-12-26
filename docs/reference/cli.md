# Commands

```text
stato <command> [flags]
```

In the scripts of `package.json` the program is called `stato`. On the command line, write `npx statosphere <command>`. Do not write `npx stato`: that name belongs to an unrelated package on npm.

| Command | What it does |
| ------- | ------------ |
| [`stato dev`](#stato-dev) | Serves the site while you work on it |
| [`stato build`](#stato-build) | Writes the site to `dist` |
| [`stato preview`](#stato-preview) | Serves `dist` |
| [`stato check`](#stato-check) | Reports type errors and compiler errors. Writes no output |
| [`stato explain <name>`](#stato-explain-name) | Shows what one component compiles to |

Every command takes `--config <path>`, the path of the config file. The default is `stato.config.ts` in the current folder. The folder of the config file is the project folder: `src`, `dist` and `tsconfig.json` are looked up there.

`stato --help` lists the commands with their flags, and `stato --version` prints the version. A command refuses a flag it has no use for.

## Exit codes

| Code | When |
| ---- | ---- |
| `0` | The command did its work. Warnings do not change this |
| `1` | There was an error: in the site, in the config or in the command line |

`stato dev` and `stato preview` run until you press Ctrl+C.

## `stato dev`

Starts the development server and applies each edit to the open page.

| Flag | Default | Meaning |
| ---- | ------- | ------- |
| `--port <n>` | `5173` | The port. One that is in use is an error |
| `--host <addr>` | `localhost` | The address to listen on |
| `--config <path>` | `stato.config.ts` | The config file |

With another `--host`, such as `0.0.0.0`, other machines can open the site, and the server prints a warning, because they can also read your source. A request whose `Host` header names another host than the one you gave is refused.

Add `?nojs` to the address of a page to see it without scripts, and `?explain` to see which components have a script, how large it is and what data it reads.

What development leaves out: type errors (use `stato check`), and the checks that need the whole site, such as broken links (use `stato build`).

## `stato build`

Builds the site and replaces the output folder. When anything fails, it writes nothing and the old folder stays.

| Flag | Default | Meaning |
| ---- | ------- | ------- |
| `--report json` | a text report | Prints the report as JSON on standard output |
| `--sourcemap` | off | Writes a `.map` file beside each script. It holds your source code |
| `--watch` | off | Only for a [library](../libraries.md): builds again after each edit, until you press Ctrl+C. A failed build leaves the last good one in place |
| `--emit <list>` | nothing | Writes `_headers`, `_redirects` or both: `--emit headers`, `--emit redirects` or `--emit headers,redirects`. See [Hosting](../hosting.md#hosts-that-read-_headers-and-_redirects) |
| `--config <path>` | `stato.config.ts` | The config file |

A library has no pages to serve or host, so `stato dev`, `stato preview` and `--emit` are refused for one; `stato check` and `stato explain` work.

The build does not report type errors. Run `stato check` before it, for example with `"build": "stato check && stato build"`.

### The report

```text
index.html  829 B HTML  391 B script (284 B gzip)
  chunks    _stato/counter-RYQAJH2T.js
  captures  Counter 3 B: start
budgets, largest with gzip: component 174 of 2048 B (Counter), pageJs 284 of 15360 B (/), pageHtml 533 of 153600 B (/), captures 23 of 20480 B (/)
```

- `HTML` is the size of the file.
- `script` is what the page loads at once: its inline script and the scripts of components that start at once. A script that loads later is not counted.
- `chunks` lists the script files, those that load at once first.
- `captures` lists, for each component, the bytes and the names of the data the build wrote into the page for its script.
- The last line gives the largest value of each [budget](config.md#budgets), its limit, and where it was found.

The report of a library has a line for each live component and behaviour, with its script file and the size of that file, and the budget `component`.

The text report goes to standard error, with all other messages. With `--report json`, standard output holds one JSON document:

| Key | Holds |
| --- | ----- |
| `pages[]` | `url`, `file`, `htmlBytes`, `htmlGzipBytes`, `scriptBytes`, `scriptGzipBytes`, `chunks`, `captures`, `captureGzipBytes` |
| `pages[].captures[]` | `component`, `file`, `fields`, `bytes` |
| `components[]` | Only for a library, whose `pages` is empty: `component`, `file`, `chunk`, `bytes`, `gzipBytes` |
| `budgets` | For each budget `limit`, `largest` and `at`. `at` is the component or page with the largest value, or `null` |

## `stato preview`

Serves the output folder of the last build. It does not build.

| Flag | Default | Meaning |
| ---- | ------- | ------- |
| `--level <0, 1 or 2>` | `1` | How much the pretend host can do. See [host levels](../hosting.md#what-a-host-has-to-do) |
| `--port <n>` | `4173` | The port |
| `--host <addr>` | `localhost` | The address to listen on. `0.0.0.0` lets another device on your network open the site by IP address |
| `--config <path>` | `stato.config.ts` | The config file |

| Level | The server |
| ----- | ---------- |
| `0` | Returns a file only for its exact path. For sites with `urls: "file"` |
| `1` | Also returns `index.html` for a path that ends in `/` |
| `2` | Also sends the headers and redirects of the manifest, your `404.html`, and compressed text |

At levels 0 and 1 an unknown address gives a plain "Not found". Use `--level 2` to see your own 404 page.

## `stato check`

Reports TypeScript's errors in every file, and the compiler's errors in the pages and all they import. A component that no page uses yet is not compiled, so put it on a page before you trust a silent result. The command prints nothing when there is nothing to report.

It compiles but does not render, so it does not find what only shows when pages are made: codes that start with `SS2`, with the exception of those about the names of page files. `stato build` finds them.

## `stato explain <name>`

Prints what one component compiles to. `<name>` is the component's name, or `<file>#<name>` when two components share it, such as `src/components/counter.tsx#Counter`. An unknown name prints the list of names. It takes `--config` and no other flag.

The output has these parts, each under a line such as `== markers ==`:

| Part | Holds |
| ---- | ----- |
| `component` | The file, the name, the id, and `live` or `static` |
| `markers` | The elements the script looks up: a number, the tag, and its uses: `binding`, `handler`, `ref`, `row` or `branch` |
| `captures` | The data the script reads from the page |
| `server` | The code that writes the HTML at build time |
| `client` | The code that runs in the browser, before it is made smaller. Only for a live component |

[Concepts](../concepts.md#ask-what-ships) reads an example.
