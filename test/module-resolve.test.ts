import assert from "node:assert/strict";
import { test } from "node:test";
import { serverModuleResolver } from "../src/build/module-resolve.ts";

const folder = "file:///site/node_modules/.cache/statosphere/";
const conditions = ["node", "import"];

const counted = () => {
  const asked: string[] = [];
  const resolve = serverModuleResolver(folder);
  const ask = (specifier: string, parentURL: string | undefined, importAttributes = {}, wanted = conditions) =>
    resolve(specifier, { parentURL, conditions: wanted, importAttributes }, (name) => {
      asked.push(name);
      if (name === "missing") throw new Error("not found");
      return { url: `file:///found/${name}`, format: "module" };
    });
  return { asked, ask };
};

test("a module of the build is found from its name alone", () => {
  const { asked, ask } = counted();
  const parent = `${folder}src/pages/posts/[id]-ABCDEF12.mjs`;
  assert.equal(ask("../../card-12345678.mjs", parent).url, `${folder}src/card-12345678.mjs`);
  assert.equal(ask("./my page-12345678.mjs", parent).url, `${folder}src/pages/posts/my%20page-12345678.mjs`);
  assert.deepEqual(asked, []);
});

test("a package is looked for once, and again after it was missing", () => {
  const { asked, ask } = counted();
  for (const name of ["a", "b"]) assert.equal(ask("statosphere/render", `${folder}src/${name}-12345678.mjs`).url, "file:///found/statosphere/render");
  assert.throws(() => ask("missing", `${folder}a-12345678.mjs`));
  assert.throws(() => ask("missing", `${folder}a-12345678.mjs`));
  assert.deepEqual(asked, ["statosphere/render", "missing", "missing"]);
});

test("require and import of one package are looked for apart", () => {
  const { asked, ask } = counted();
  ask("pkg", `${folder}a-12345678.mjs`);
  ask("pkg", `${folder}a-12345678.mjs`, {}, ["node", "require"]);
  assert.deepEqual(asked, ["pkg", "pkg"]);
});

test("everything else is left to Node", () => {
  const { asked, ask } = counted();
  ask("./data.json", `${folder}a-12345678.mjs`);
  ask("./data.json", `${folder}src/b-12345678.mjs`);
  ask("./x-12345678.mjs", "file:///site/node_modules/pkg/index.js");
  ask("pkg", "file:///site/node_modules/pkg/index.js");
  ask("pkg", undefined);
  ask("data", `${folder}a-12345678.mjs`, { type: "json" });
  ask("data", `${folder}a-12345678.mjs`, { type: "json" });
  assert.equal(asked.length, 7);
});
