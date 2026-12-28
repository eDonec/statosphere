# Config

Every option of `stato.config.ts`, with its default.

```ts
import { defineConfig } from "statosphere";

export default defineConfig({
  site: "https://example.com",
  redirects: { "/old/": "/" },
  csp: { "connect-src": "'self' https://api.example.com", "img-src": "'self' data: https://images.example.com" },
  budgets: { component: 3000 },
  load: { visibleMargin: "400px", idleTimeout: 1000 },
  speculation: true,
});
```

| Option | Default | Meaning |
| --- | --- | --- |
| `site` | required | The address of the site, without a path. Used for `url.href`, the sitemap and redirects |
| `base` | `"/"` | The folder the site is served from, such as `"/docs/"`. Links in the HTML get it by themselves |
| `urls` | `"directory"` | `"directory"` writes `about/index.html`. `"file"` writes `about.html`, for hosts that know no folders |
| `srcDir`, `outDir`, `publicDir` | `"src"`, `"dist"`, `"public"` | Folders |
| `assetsDir` | `"_stato"` | The folder in the output for scripts, CSS and imported files |
| `css` | `"split"` | `"split"`: CSS for each page. `"site"`: one file |
| `scripts` | `"modules"` | `"inline"` puts all script in the page, for hosts that send `.js` with a wrong type |
| `entry` | `"inline"` | `"file"` writes the small script that starts a page to a file, for a policy with no inline script |
| `csp` | a strict policy | Directives to replace or add. `false` for a directive removes it, `csp: false` writes no policy |
| `redirects` | `{}` | Old path to new path or address |
| `links` | `"error"` | A broken internal link: `"error"`, `"warn"` or `"off"` |
| `load` | `{ visibleMargin: "200px", idleTimeout: 2000 }` | How early `load="visible"` and `"idle"` start |
| `speculation` | `false` | `true` lets browsers fetch linked pages ahead |
| `budgets` | `{ component: 2048, pageJs: 15360, pageHtml: 153600, captures: 20480 }` | Bytes after gzip. A larger one is the warning `SS2060` |
| `target` | `"es2022"` | The JavaScript the browser code may use |
| `esbuildPlugins` | `[]` | esbuild plugins for CSS and other files |
| `workers` | `"auto"` | The most processes that render pages |
| `library` | none | Builds a package instead of a site: `npx statosphere guide library` |

An unknown option or a wrong value is an error.

`tsconfig.json` needs these. `strict` matters, because the compiler reads the types.

```json
{
  "compilerOptions": {
    "jsx": "preserve",
    "jsxImportSource": "statosphere",
    "types": ["statosphere", "node"],
    "module": "esnext",
    "moduleResolution": "bundler",
    "strict": true,
    "skipLibCheck": true
  }
}
```

## Commands

```sh
npx statosphere dev --port 5173 --host localhost
npx statosphere check --report json
npx statosphere build --report json --sourcemap --emit headers,redirects
npx statosphere preview --level 1
npx statosphere look / /films/ --width 390
npx statosphere look visits.ts
npx statosphere explain Counter
npx statosphere guide lists
```

- In the scripts of `package.json` the program may be called `stato`. On the command line write `npx statosphere`: the npm package `stato` is another program.
- `--config <path>` takes another config file. Its folder is the project folder.
- On the dev server, `?nojs` after an address shows the page without scripts, and `?explain` what its components ship.
- `dev` and `preview` run until they are stopped. `check`, `build`, `look` and `explain` end by themselves.
- `look` with a file runs the visits in it, which click and type: `npx statosphere guide browser`.
- `preview` listens on port 4173, `dev` on 5173, and `--port` sets another. Both print the address.
