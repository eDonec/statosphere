import assert from "node:assert/strict";
import { join, resolve } from "node:path";
import { after, before, describe, test } from "node:test";
import { type Aliases, createAliases, targetsOf } from "../src/compiler/aliases.ts";
import { openSession, type Session } from "../src/compiler/ts/session.ts";
import { removeSite, writeSite } from "./helpers/site.ts";

describe("the places an alias leads to", () => {
  const from = resolve("/site");
  const paths = { "@/*": ["./src/*"], "@/ui/*": ["./kit/*", "./more/*"], "@/*.css": ["./styles/*.css"], "@/ui/x": ["./x.ts"], one: ["./one.ts"], "*-icon": ["./icons/*"] };
  const cases: readonly (readonly [string, readonly string[] | undefined])[] = [
    ["@/lib/a", ["src/lib/a"]],
    ["@/ui/b", ["kit/b", "more/b"]],
    ["@/ui/x", ["x.ts"]],
    ["@/", ["src"]],
    ["one", ["one.ts"]],
    ["one/two", undefined],
    ["star-icon", ["icons/star"]],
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
      "base.json": '{ "compilerOptions": { "paths": { "~/*": ["./src/*"] } } }',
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
    assert.equal(aliases.asRelative("./a", join(root, "src/x.tsx")), undefined);
  });

  test("are those of the nearest config, which counts for a file and not in node_modules", () => {
    assert.equal(aliases.file("@/c.css", join(root, "kit/src/x.tsx")), join(root, "kit/src/c.css"));
    assert.equal(aliases.file("@/none.css", join(root, "kit/src/x.tsx")), undefined);
    assert.equal(aliases.file("~/deep/b.css", join(root, "kit/src/x.tsx")), undefined);
    assert.equal(aliases.asRelative("@/c", join(root, "kit/src/x.tsx")), undefined);
    assert.equal(aliases.file("@/c.css", join(root, "node_modules/kit/src/x.tsx")), undefined);
  });
});
