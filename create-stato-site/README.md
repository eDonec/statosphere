# create-stato-site

Makes a new site with [StatoSphere](https://www.statosphere.dev), which turns JSX and TypeScript into plain HTML plus one small script per interactive component.

```sh
npx create-stato-site
```

Or `pnpm create stato-site`, `yarn create stato-site` or `bun create stato-site`. It needs Node 22.18 or later, and of Yarn either 1 or a recent 4: 4.19 works, and 4.14 cannot install TypeScript 7.

With Yarn 1, leave the version out: `yarn create stato-site@latest` installs the package and then looks for a program named `create-stato-site@latest`. This works with every Yarn:

```sh
npx create-stato-site@latest my-site --pm yarn
```

It asks where the site should go, where to start, how to style it, whether to set up tests and which package manager to use.

| Starter | Holds |
| ------- | ----- |
| Static | A home page, with no script |
| Interactive | A counter, a converter and a search |
| Routes | Several pages, and one page for each note |
| Store | Routes, and notes the visitor can save |

Each comes with plain CSS or Tailwind CSS. With tests, every component and every page has one.

A flag answers each question. `npx create-stato-site --help` lists them.

## Licence

[MIT](LICENSE)
