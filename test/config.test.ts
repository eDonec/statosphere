import assert from "node:assert/strict";
import { existsSync, mkdirSync, readdirSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { parseCommandLine } from "../src/cli/args.ts";
import { main } from "../src/cli/main.ts";
import { loadConfig } from "../src/config/load.ts";
import { validateConfig } from "../src/config/validate.ts";
import { defineConfig } from "../src/index.ts";

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");

function refusal(value: unknown, option: string): void {
  assert.throws(
    () => validateConfig(value),
    (error: unknown) => error instanceof Error && error.message.includes(`"${option}"`),
  );
}

function capture(): { lines: string[]; io: { out: (line: string) => void; err: (line: string) => void } } {
  const lines: string[] = [];
  return { lines, io: { out: (line) => lines.push(line), err: (line) => lines.push(line) } };
}

test("defineConfig returns the object it is given", () => {
  const config = { site: "https://example.com" };
  assert.equal(defineConfig(config), config);
});

test("a config with only site gets every default of SPEC 5.3", () => {
  assert.deepEqual(validateConfig({ site: "https://example.com" }), {
    site: "https://example.com",
    base: "/",
    srcDir: "src",
    outDir: "dist",
    publicDir: "public",
    assetsDir: "_stato",
    urls: "directory",
    scripts: "modules",
    entry: "inline",
    css: "split",
    target: "es2022",
    csp: {
      "default-src": "'self'",
      "script-src": "'self'",
      "style-src": "'self'",
      "style-src-attr": "'unsafe-inline'",
      "img-src": "'self' data:",
      "connect-src": "'self'",
      "base-uri": "'none'",
      "form-action": "'self'",
      "object-src": "'none'",
    },
    budgets: { component: 2048, pageJs: 15360, pageHtml: 153600, captures: 20480 },
    redirects: {},
    links: "error",
    load: { visibleMargin: "200px", idleTimeout: 2000 },
    speculation: false,
    esbuildPlugins: [],
  });
});

test("a missing site is refused naming the option", () => {
  refusal({}, "site");
  refusal({ site: "not a url" }, "site");
});

test("an unknown key is refused naming the option", () => {
  refusal({ site: "https://example.com", deploy: {} }, "deploy");
});

test("a value of the wrong type is refused naming the option", () => {
  refusal({ site: "https://example.com", base: 1 }, "base");
  refusal({ site: "https://example.com", urls: "flat" }, "urls");
  refusal({ site: "https://example.com", css: true }, "css");
  refusal({ site: "https://example.com", links: "ignore" }, "links");
  refusal({ site: "https://example.com", target: [] }, "target");
  refusal({ site: "https://example.com", esbuildPlugins: [{ name: "x" }] }, "esbuildPlugins");
  refusal({ site: "https://example.com", esbuildPlugins: {} }, "esbuildPlugins");
  assert.throws(() => validateConfig(null), /config/i);
});

test("urls file is accepted", () => {
  assert.equal(validateConfig({ site: "https://example.com", urls: "file" }).urls, "file");
});

test("esbuild plugins are kept", () => {
  const plugin = { name: "x", setup() {} };
  assert.deepEqual(validateConfig({ site: "https://example.com", esbuildPlugins: [plugin] }).esbuildPlugins, [plugin]);
});

test("an option of a later milestone accepts only its default", () => {
  const site = "https://example.com";
  const defaults = validateConfig({ site });
  assert.deepEqual(
    validateConfig({
      site,
      scripts: "modules",
      entry: "inline",
      csp: defaults.csp,
      budgets: defaults.budgets,
      redirects: {},
      load: defaults.load,
      speculation: false,
    }),
    defaults,
  );
  refusal({ site, scripts: "inline" }, "scripts");
  refusal({ site, entry: "file" }, "entry");
  refusal({ site, csp: false }, "csp");
  refusal({ site, csp: { ...defaults.csp, "connect-src": "'self' https://api.example.com" } }, "csp");
  refusal({ site, budgets: { ...defaults.budgets, component: 1 } }, "budgets");
  refusal({ site, redirects: { "/old/": "/new/" } }, "redirects");
  refusal({ site, load: { visibleMargin: "0px", idleTimeout: 2000 } }, "load");
  refusal({ site, speculation: true }, "speculation");
  assert.throws(() => validateConfig({ site, scripts: "inline" }), /M7/);
  assert.throws(() => validateConfig({ site, load: {} }), /M3/);
});

test("a stato.config.ts written in TypeScript loads", async () => {
  const root = join(repoRoot, ".tmp", "config-load");
  rmSync(root, { recursive: true, force: true });
  mkdirSync(join(root, "node_modules"), { recursive: true });
  symlinkSync(repoRoot, join(root, "node_modules", "statosphere"), "junction");
  writeFileSync(join(root, "site.ts"), 'export const site: string = "https://example.com";\n');
  writeFileSync(
    join(root, "stato.config.ts"),
    [
      'import { defineConfig } from "statosphere";',
      'import { site } from "./site.ts";',
      'const urls: "file" = "file";',
      "export default defineConfig({ site, urls });",
      "",
    ].join("\n"),
  );
  writeFileSync(join(root, "other.config.ts"), 'export default { site: "https://other.example.com" };\n');
  const [first, second] = await Promise.all([loadConfig(root), loadConfig(root)]);
  assert.equal(first.site, "https://example.com");
  assert.equal(first.urls, "file");
  assert.equal(first.outDir, "dist");
  assert.deepEqual(second, first);
  assert.equal((await loadConfig(root, "other.config.ts")).site, "https://other.example.com");
  const cache = join(root, "node_modules", ".cache", "statosphere");
  assert.deepEqual(existsSync(cache) ? readdirSync(cache) : [], []);
  await assert.rejects(loadConfig(root, "missing.config.ts"), /missing\.config\.ts/);
});

test("a config without a default export is refused", async () => {
  const root = join(repoRoot, ".tmp", "config-no-default");
  rmSync(root, { recursive: true, force: true });
  mkdirSync(root, { recursive: true });
  writeFileSync(join(root, "stato.config.ts"), "export const site = 1;\n");
  await assert.rejects(loadConfig(root), /default export/);
});

test("flags are parsed", () => {
  assert.deepEqual(
    parseCommandLine(["preview", "--config", "x.config.ts", "--port", "8080", "--host", "0.0.0.0", "--level", "2"]),
    { command: "preview", positionals: [], flags: { config: "x.config.ts", port: 8080, host: "0.0.0.0", level: 2 } },
  );
  assert.deepEqual(parseCommandLine(["build", "--report", "json"]), {
    command: "build",
    positionals: [],
    flags: { report: "json" },
  });
  assert.deepEqual(parseCommandLine(["explain", "Counter"]), {
    command: "explain",
    positionals: ["Counter"],
    flags: {},
  });
});

test("an unknown or malformed flag is refused", () => {
  assert.throws(() => parseCommandLine(["build", "--sourcemap"]), /--sourcemap/);
  assert.throws(() => parseCommandLine(["build", "--nope"]), /--nope/);
  assert.throws(() => parseCommandLine(["build", "--report", "text"]), /--report/);
  assert.throws(() => parseCommandLine(["preview", "--level", "3"]), /--level/);
  assert.throws(() => parseCommandLine(["preview", "--port", "http"]), /--port/);
  assert.throws(() => parseCommandLine(["preview", "--port"]), /--port/);
});

test("an unknown command exits with code 1", async () => {
  const { lines, io } = capture();
  assert.equal(await main(["deploy"], io), 1);
  assert.equal(lines.length, 1);
  assert.match(lines[0] ?? "", /deploy/);
  assert.equal(await main([], capture().io), 1);
});

test("an unknown flag exits with code 1", async () => {
  const { lines, io } = capture();
  assert.equal(await main(["dev", "--sourcemap"], io), 1);
  assert.match(lines.join("\n"), /--sourcemap/);
});

test("commands of later milestones name their milestone and exit with code 1", async () => {
  const expected: [string, RegExp][] = [
    ["dev", /^stato dev arrives in M2\.$/],
    ["check", /^stato check arrives in M1\.$/],
    ["explain", /^stato explain arrives in M3\.$/],
    ["build", /^stato build arrives in M0 task 11\.$/],
    ["preview", /^stato preview arrives in M0 task 11\.$/],
  ];
  for (const [command, message] of expected) {
    const { lines, io } = capture();
    assert.equal(await main([command], io), 1);
    assert.equal(lines.length, 1);
    assert.match(lines[0] ?? "", message);
  }
});
