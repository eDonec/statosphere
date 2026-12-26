import assert from "node:assert/strict";
import { after, describe, test } from "node:test";
import { loadConfig } from "../src/config/load.ts";
import { validateConfig } from "../src/config/validate.ts";
import { removeSite, writeSite } from "./helpers/site.ts";

const library = { entries: { index: "src/index.ts" } };

const refusal = (value: unknown): string => {
  try {
    validateConfig(value);
  } catch (error) {
    return (error as Error).message;
  }
  return "";
};

describe("the library option", () => {
  test("needs no site, and keeps the options that are not about pages", () => {
    const config = validateConfig({ library, css: "site", outDir: "out", target: "es2023", budgets: { component: 100 }, load: { idleTimeout: 1 }, scripts: "modules" });
    assert.deepEqual(config.library, library);
    assert.equal(config.base, "/");
    assert.equal(config.budgets.component, 100);
  });

  test("takes mount", () => {
    for (const mount of [true, false]) assert.deepEqual(validateConfig({ library: { ...library, mount } }).library, { ...library, mount });
  });

  test("a site has none", () => {
    assert.equal(validateConfig({ site: "https://example.com" }).library, undefined);
  });

  for (const path of ["../x.ts", "/x.ts", "src/x.d.ts", "src/x.client.ts", "src/x.js"]) {
    test(`refuses the entry ${path}`, () => {
      assert.throws(() => validateConfig({ library: { entries: { index: path } } }), /Config option "library" has the entry "index" at/);
    });
  }

  for (const [option, value] of Object.entries({
    site: "https://example.com",
    base: "/a/",
    urls: "file",
    entry: "inline",
    redirects: {},
    links: "off",
    speculation: false,
    csp: false,
    publicDir: "public",
    srcDir: "source",
    workers: 2,
  })) {
    test(`refuses ${option} beside it, which is about pages`, () => {
      assert.match(refusal({ library, [option]: value }), new RegExp(`^Config option "${option}" is about the pages of a site`));
    });
  }

  test('refuses scripts: "inline" and the budgets of a page', () => {
    assert.match(refusal({ library, scripts: "inline" }), /^Config option "scripts" cannot be "inline"/);
    assert.match(refusal({ library, budgets: { pageJs: 1 } }), /^Config option "budgets" has "pageJs", which measures a page of a site/);
  });

  for (const [name, value, message] of [
    ["a list", [], /must be an object with entries/],
    ["no entries", {}, /must have entries/],
    ["empty entries", { entries: {} }, /must have entries/],
    ["an entry that is no path", { entries: { index: 1 } }, /has the entry "index" with no path/],
    ["a name with a folder", { entries: { "a/b": "src/a.ts" } }, /has an entry named "a\/b"/],
    ["a name with a dot in front", { entries: { ".a": "src/a.ts" } }, /has an entry named "\.a"/],
    ["two names that are one file on some disks", { entries: { Index: "src/a.ts", index: "src/b.ts" } }, /has the entries "Index" and "index"/],
    ["a behaviour", { entries: { index: "src/a.client.ts" } }, /has the entry "index" at "src\/a\.client\.ts"/],
    ["a stylesheet", { entries: { index: "src/a.css" } }, /has the entry "index" at "src\/a\.css"/],
    ["a mount that is no boolean", { ...library, mount: "yes" }, /has mount as "yes": it is true or false/],
    ["another key", { ...library, name: "x" }, /has no key "name"/],
  ] as const) {
    test(`refuses ${name}`, () => {
      const found = refusal({ library: value });
      assert.match(found, /^Config option "library" /);
      assert.match(found, message);
    });
  }

  test('refuses an assetsDir named "chunks", the folder of the shared modules', () => {
    assert.match(refusal({ library, assetsDir: "chunks" }), /^Config option "assetsDir" cannot be "chunks"/);
    assert.match(refusal({ library, assetsDir: "./Chunks/a" }), /^Config option "assetsDir" cannot/);
    assert.match(refusal({ library, assetsDir: "./" }), /^Config option "assetsDir" must name a folder/);
  });
});

describe("the package of a library", () => {
  const names: string[] = [];
  after(() => names.forEach(removeSite));
  const load = (name: string, files: Readonly<Record<string, string>>) => {
    names.push(name);
    return loadConfig(writeSite(name, { "stato.config.ts": `export default { library: ${JSON.stringify(library)} };\n`, ...files }));
  };

  test("gives its name to the config", async () => {
    const { library: found } = await load("library-config-name", { "package.json": '{ "name": "@acme/blocks" }', "src/index.ts": "" });
    assert.deepEqual(found, { ...library, name: "@acme/blocks" });
  });

  test("must have one", async () => {
    await assert.rejects(load("library-config-none", { "src/index.ts": "" }), /"library" needs a package\.json with a name beside the config file/);
    await assert.rejects(load("library-config-unnamed", { "package.json": "{}", "src/index.ts": "" }), /"library" needs a package\.json with a name/);
  });

  test("must hold each entry", async () => {
    await assert.rejects(load("library-config-missing", { "package.json": '{ "name": "a" }' }), /"library" has the entry "index" at "src\/index\.ts", which is no file/);
  });
});
