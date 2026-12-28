<p align="center">
  <a href="https://www.statosphere.dev">
    <picture>
      <source media="(prefers-color-scheme: dark)" srcset="https://raw.githubusercontent.com/eDonec/statosphere/master/.github/assets/logo-dark.svg">
      <img src="https://raw.githubusercontent.com/eDonec/statosphere/master/.github/assets/logo-light.svg" alt="StatoSphere" width="360">
    </picture>
  </a>
</p>

<p align="center">JSX and TypeScript in, plain HTML out, with one small script per interactive component.</p>

<p align="center">
  <a href="https://www.npmjs.com/package/statosphere"><img src="https://img.shields.io/npm/v/statosphere" alt="Version on npm"></a>
  <a href="https://github.com/eDonec/statosphere/actions/workflows/ci.yml"><img src="https://github.com/eDonec/statosphere/actions/workflows/ci.yml/badge.svg?branch=master" alt="CI"></a>
  <a href="LICENSE"><img src="https://img.shields.io/npm/l/statosphere" alt="MIT licence"></a>
</p>

- **No runtime.** No hydration, no virtual DOM and no library in the browser.
- **HTML first.** Every page is complete before any script runs. A page with nothing interactive gets no script.
- **Any host.** The output is a folder of files.

## Getting started

```sh
npx create-stato-site
```

It asks where to start, how to style the site and whether to set up tests. pnpm, yarn and bun work too, as in `pnpm create stato-site`.

A component is a function, and its state is a variable:

```tsx
export function Counter({ start }: { start: number }) {
  let count = $state(start);

  return (
    <p>
      <button type="button" onClick={() => (count += 1)}>Add one</button> <output>{count}</output>
    </p>
  );
}
```

A page is a file in `src/pages/`:

```tsx
import { Head } from "statosphere";
import { Counter } from "../components/counter";

export default function Home() {
  return (
    <main>
      <Head>
        <title>My site</title>
      </Head>
      <h1>Hello</h1>
      <Counter start={5} />
    </main>
  );
}
```

In the folder of the site:

```sh
npx statosphere dev      # develop, with each edit applied to the open page
npx statosphere build    # write the site to dist/
npx statosphere look     # open the built pages in a browser and report what goes wrong
npx statosphere guide    # print the documentation, with no network
```

## Documentation

Guides, reference and error codes are on [www.statosphere.dev](https://www.statosphere.dev/docs).

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md).

## Licence

[MIT](LICENSE)
