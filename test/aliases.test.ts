import assert from "node:assert/strict";
import { readFileSync, realpathSync, writeFileSync } from "node:fs";
import { join, relative, resolve } from "node:path";
import { after, before, describe, test } from "node:test";
import { type Aliases, createAliases, targetsOf } from "../src/compiler/aliases.ts";
import { stampsOf } from "../src/compiler/ts/configs.ts";
import { openSession, type Session } from "../src/compiler/ts/session.ts";
import { createDevSite } from "../src/dev/site.ts";
import { devFiles } from "./helpers/dev-site.ts";
import { removeSite, writeSite } from "./helpers/site.ts";

describe("the places an alias leads to", () => {
  const from = resolve("/site");
  const paths = { "@/*": ["./src/*"], "@/ui/*": ["./kit/*", "./more/*"], "@/*.css": ["./styles/*.css"], "@/ui/x": ["./x.ts"], one: ["./one.ts"], "*-icon": ["./icons/*"], "lib/*": ["./one/*"], "lib/*x": ["./two/*"], "#/*": ["./src/*"] };
  const cases: readonly (readonly [string, readonly string[] | undefined])[] = [
    ["@/lib/a", ["src/lib/a"]],
    ["@/ui/b", ["kit/b", "more/b"]],
    ["@/ui/x", ["x.ts"]],
    ["@/", ["src"]],
    ["one", ["one.ts"]],
    ["one/two", undefined],
    ["star-icon", ["icons/star"]],
    // esbuild takes the longer of two keys that agree up to the `*`, and it is what bundles the module.
    ["lib/ax", ["two/a"]],
    ["lib/ay", ["one/ay"]],
    ["#/a", ["src/a"]],
    ["words", undefined],
    ["@scope/a", undefined],
    ["@/$&", ["src/$&"]],
  ];
  for (const [specifier, expected] of cases) {
    test(`of ${specifier}`, () => assert.deepEqual(targetsOf({ paths, from }, specifier), expected?.map((path) => resolve(from, path))));
  }

  test("ends with the folder of `baseUrl`", () => {
    assert.deepEqual(targetsOf({ paths, from, baseUrl: from }, "@/a"), [resolve(from, "src/a"), resolve(from, "@/a")]);
    assert.deepEqual(targetsOf({ paths, from, baseUrl: from }, "words"), [resolve(from, "words")]);
  });
});

describe("the aliases of a site", () => {
  let root: string;
  let session: Session;
  let aliases: Aliases;
  before(() => {
    root = writeSite("aliases", {
      "base.json": '{ "compilerOptions": { "paths": { "~/*": ["./src/*"], "#/*": ["./src/*"] } } }',
      "tsconfig.json": '{ // a comment\n "extends": "./base.json", "include": ["src"] }',
      "src/a.ts": "export const a = 1;\n",
      "src/deep/b.css": "",
      "kit/tsconfig.json": '{ "compilerOptions": { "paths": { "@/*": ["./src/*"] } } }',
      "kit/src/c.css": "",
      "node_modules/kit/tsconfig.json": '{ "compilerOptions": { "paths": { "@/*": ["./src/*"] } } }',
      "node_modules/kit/src/c.css": "",
    });
    session = openSession(join(root, "tsconfig.json"));
    aliases = createAliases(root, session);
  });
  after(() => {
    session.close();
    removeSite("aliases");
  });

  test("come with the config it extends, and lead from the folder of the importer", () => {
    assert.equal(aliases.asRelative("~/a", join(root, "src/deep/x.tsx")), "../a");
    assert.equal(aliases.asRelative("~/deep/b", join(root, "src/x.tsx")), "./deep/b");
    assert.equal(aliases.asRelative("words", join(root, "src/x.tsx")), undefined);
    assert.equal(aliases.asRelative("#/a", join(root, "src/deep/x.tsx")), "../a");
    assert.equal(aliases.asRelative("#own", join(root, "src/x.tsx")), undefined);
    assert.equal(aliases.file("#/deep/b.css", join(root, "src/x.tsx")), join(root, "src/deep/b.css"));
    assert.equal(aliases.asRelative("./a", join(root, "src/x.tsx")), undefined);
  });

  test("are those of the nearest config, which counts for a file and not in node_modules", () => {
    assert.equal(aliases.file("@/c.css", join(root, "kit/src/x.tsx")), join(root, "kit/src/c.css"));
    assert.equal(aliases.file("@/none.css", join(root, "kit/src/x.tsx")), undefined);
    assert.equal(aliases.file("~/deep/b.css", join(root, "kit/src/x.tsx")), undefined);
    assert.equal(aliases.asRelative("@/c", join(root, "kit/src/x.tsx")), undefined);
    assert.equal(aliases.file("@/c.css", join(root, "node_modules/kit/src/x.tsx")), undefined);
  });

  test("are read again after a rebuild has begun", () => {
    const base = join(root, "base.json");
    const text = readFileSync(base, "utf8");
    writeFileSync(base, text.replace('"~/*": ["./src/*"]', '"~/*": ["./src/deep/*"]'));
    writeFileSync(join(root, "src/deep/tsconfig.json"), '{ "compilerOptions": { "paths": { "@/*": ["./*"] } } }');
    assert.equal(aliases.asRelative("~/b", join(root, "src/x.tsx")), "./b");
    assert.equal(aliases.file("@/b.css", join(root, "src/deep/x.tsx")), undefined);
    aliases.forget();
    assert.equal(aliases.asRelative("~/b", join(root, "src/x.tsx")), "./deep/b");
    assert.equal(aliases.file("@/b.css", join(root, "src/deep/x.tsx")), join(root, "src/deep/b.css"));
  });
});

describe("what the configs of a site add up to", () => {
  after(() => removeSite("aliases-chain"));

  test("follows each config that they extend, and one that appears", () => {
    const top = writeSite("aliases-chain", {
      "tsconfig.json": '{ "extends": ["./config/one", "kit/base.json", "none/base.json"], "include": ["src"] }',
      "config/one.json": '{ "extends": "../two.json", "compilerOptions": { "strict": true } }',
      "two.json": '{ "compilerOptions": { "module": "esnext", "moduleResolution": "bundler", "noEmit": true } }',
      "node_modules/kit/package.json": '{ "name": "kit" }',
      "node_modules/kit/base.json": '{ "compilerOptions": { "noImplicitAny": true } }',
      "src/x.ts": "export const x = 1;\n",
    });
    const read = (file: string): unknown => JSON.parse(readFileSync(file, "utf8"));
    const missing = stampsOf(join(top, "tsconfig.json"), read);
    assert.equal(missing.whole, false);
    writeFileSync(join(top, "tsconfig.json"), '{ "extends": ["./config/one", "kit/base.json"], "include": ["src"] }');
    const { stamps, whole } = stampsOf(join(top, "tsconfig.json"), read);
    assert.equal(whole, true);
    assert.deepEqual(stamps.filter(([, stamp]) => stamp !== "").map(([file]) => relative(realpathSync(top), realpathSync(file)).replaceAll("\\", "/")).sort(), ["config/one.json", "node_modules/kit/base.json", "tsconfig.json", "two.json"]);

    const chain = openSession(join(top, "tsconfig.json"));
    try {
      let last = chain.settings();
      assert.equal(chain.settings(), last);
      for (const [file, text] of [["two.json", '{ "compilerOptions": { "module": "esnext", "moduleResolution": "bundler", "noEmit": false } }'], ["node_modules/kit/base.json", '{ "compilerOptions": { "noImplicitAny": false } }'], ["config/one.json", '{ "compilerOptions": { "strict": true } }']] as const) {
        writeFileSync(join(top, file), text);
        const now = chain.settings();
        assert.notEqual(now, last, file);
        last = now;
      }
    } finally {
      chain.close();
    }
  });
});

describe("an alias in dev", () => {
  const options = JSON.parse(devFiles["tsconfig.json"] ?? "{}").compilerOptions as object;
  const config = (folder: string): string => JSON.stringify({ compilerOptions: { ...options, paths: { "~/*": [`${folder}/*`] } } });
  const page = (more = ""): string => `import { tally, add } from "~/tally";\nexport function Counter() {\n  return <button${more} onClick={add}>{tally.from} {tally.n}{tally.more}</button>;\n}\nexport default function Page() {\n  return <main><Counter /></main>;\n}\n`;
  const names: string[] = [];
  after(() => names.forEach(removeSite));

  for (const [name, base, reported] of [["the root", "web/config/base.json", true], ["a folder above the root, which nothing watches", "base.json", false]] as const) {
    test(`follows a config in ${name} that it extends`, async () => {
      const site = `aliases-dev-${reported ? "in" : "above"}`;
      names.push(site);
      const to = (letter: string): string => config(reported ? `../src/${letter}` : `./web/src/${letter}`);
      const top = writeSite(site, {
        ...Object.fromEntries(Object.entries(devFiles).map(([path, text]) => [`web/${path}`, text])),
        "web/tsconfig.json": JSON.stringify({ extends: reported ? "./config/base.json" : "../base.json", include: ["src"] }),
        [base]: to("a"),
        "web/src/a/tally.ts": 'export const tally = { n: 0, from: "object", more: true };\nexport const add = (): void => { tally.n++; };\n',
        "web/src/b/tally.ts": 'export const tally = $store({ n: 0, from: "store", more: "!" });\nexport const add = (): void => { tally.n++; };\n',
        "web/src/pages/index.tsx": page(),
      });
      const root = join(top, "web");
      const dev = createDevSite({ root, cacheDir: join(root, "node_modules/.cache/statosphere-dev/4000"), log: () => undefined });
      const html = async (): Promise<string> => {
        assert.deepEqual(dev.errors(), []);
        const route = dev.build()?.routes.find(({ pattern }) => pattern === "/");
        assert.ok(route !== undefined);
        const shown = await dev.render(route, {});
        return shown?.ok === true ? shown.page : "";
      };
      try {
        await dev.update({ added: [], changed: [], removed: [] });
        assert.match(await html(), /<button[^>]*>object 0<\/button>/);
        const file = join(top, base);
        writeFileSync(file, to("b"));
        if (reported) {
          await dev.update({ added: [], changed: [file], removed: [] });
          assert.match(await html(), /store/);
        }
        const edited = join(root, "src/pages/index.tsx");
        writeFileSync(edited, page(' lang="en"'));
        await dev.update({ added: [], changed: [edited], removed: [] });
        // The script writes the number of a store, so the build gives it an element.
        assert.match(await html(), /<button[^>]*>.*store.*<span[^>]*>0<\/span>.*!.*<\/button>/);
      } finally {
        await dev.close();
      }
    });
  }
});
