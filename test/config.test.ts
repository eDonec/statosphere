import assert from "node:assert/strict";
import { existsSync, mkdirSync, readdirSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { describe, test } from "node:test";
import { fileURLToPath } from "node:url";
import { parseCommandLine } from "../src/cli/args.ts";
import { main } from "../src/cli/main.ts";
import { loadConfig } from "../src/config/load.ts";
import { checkFolders, validateConfig } from "../src/config/validate.ts";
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
    workers: "auto",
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

test("a base that does not start with / is refused naming the option", () => {
  const site = "https://example.com";
  refusal({ site, base: "docs/" }, "base");
  refusal({ site, base: "" }, "base");
  refusal({ site, base: "https://example.com/docs/" }, "base");
  assert.equal(validateConfig({ site, base: "/docs/" }).base, "/docs/");
});

test("an assetsDir that is empty, absolute or has a .. segment is refused naming the option", () => {
  const site = "https://example.com";
  for (const assetsDir of ["", "/assets", "C:\\assets", "\\\\server\\share", "..", "../assets", "a/../../b", "a\\..\\b"]) {
    refusal({ site, assetsDir }, "assetsDir");
  }
  for (const assetsDir of ["_stato", "static/js", "a..b", "..a"]) {
    assert.equal(validateConfig({ site, assetsDir }).assetsDir, assetsDir);
  }
});

describe("the folders of a config, against the project root", () => {
  const root = resolve(repoRoot, ".tmp", "folders", "project");
  const configFile = join(root, "stato.config.ts");
  const placed = (options: Record<string, unknown>, file = configFile) => () =>
    checkFolders(validateConfig({ site: "https://example.com", ...options }), root, file);
  const refused = (options: Record<string, unknown>, option: string, file = configFile): void => {
    assert.throws(placed(options, file), (error: unknown) => error instanceof Error && error.message.includes(`"${option}"`));
  };

  test("an outDir that is the project root or a folder above it is refused", () => {
    for (const outDir of [".", "", "./", "..", "../..", root, resolve(root, "..")]) refused({ outDir }, "outDir");
  });

  test("an outDir that is or holds srcDir or publicDir is refused", () => {
    refused({ outDir: "src" }, "outDir");
    refused({ outDir: "site", srcDir: "site/src" }, "outDir");
    refused({ outDir: "public" }, "outDir");
    refused({ outDir: "web", publicDir: "web/static" }, "outDir");
  });

  test("an outDir that holds the config file is refused", () => {
    refused({ outDir: "config" }, "outDir", join(root, "config", "stato.config.ts"));
  });

  test("an outDir of its own, inside or beside the project, is accepted", () => {
    for (const outDir of ["dist", "build/out", "../project-out", "src-out", "dist/src"]) placed({ outDir })();
    placed({ outDir: "site/out", srcDir: "site/src" })();
  });

  test("loadConfig refuses an outDir of . naming the option", async () => {
    const dir = join(repoRoot, ".tmp", "config-outdir");
    rmSync(dir, { recursive: true, force: true });
    mkdirSync(dir, { recursive: true });
    writeFileSync(join(dir, "stato.config.ts"), 'export default { site: "https://example.com", outDir: "." };\n');
    await assert.rejects(loadConfig(dir), /"outDir"/);
    rmSync(dir, { recursive: true, force: true });
  });
});

test("urls file is accepted", () => {
  assert.equal(validateConfig({ site: "https://example.com", urls: "file" }).urls, "file");
});

test("esbuild plugins are kept", () => {
  const plugin = { name: "x", setup() {} };
  assert.deepEqual(validateConfig({ site: "https://example.com", esbuildPlugins: [plugin] }).esbuildPlugins, [plugin]);
});

test("workers is auto or a whole number of at least 1", () => {
  const site = "https://example.com";
  for (const workers of ["auto", 1, 6] as const) assert.equal(validateConfig({ site, workers }).workers, workers);
  for (const workers of [0, -1, 1.5, "4", null, Number.NaN]) refusal({ site, workers }, "workers");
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
  refusal({ site, speculation: true }, "speculation");
  assert.throws(() => validateConfig({ site, scripts: "inline" }), /M7/);
});

test("load takes a margin and a timeout, and a key left out keeps its default", () => {
  const site = "https://example.com";
  assert.deepEqual(validateConfig({ site }).load, { visibleMargin: "200px", idleTimeout: 2000 });
  assert.deepEqual(validateConfig(defineConfig({ site, load: { idleTimeout: 0 } })).load, { visibleMargin: "200px", idleTimeout: 0 });
  assert.deepEqual(validateConfig({ site, load: { visibleMargin: undefined, idleTimeout: undefined } }).load, { visibleMargin: "200px", idleTimeout: 2000 });
  for (const visibleMargin of ["0px", "10%", "-20px 5.5%", "1px 2px 3px", " 1px  2px 3px 4% "]) {
    assert.deepEqual(validateConfig({ site, load: { visibleMargin } }).load, { visibleMargin, idleTimeout: 2000 });
  }
  for (const visibleMargin of ["", "0", "200", "2em", "1px,2px", "1px 2px 3px 4px 5px", 200, null]) refusal({ site, load: { visibleMargin } }, "load");
  for (const idleTimeout of [-1, 1.5, "2000", null, Number.NaN, Number.POSITIVE_INFINITY]) refusal({ site, load: { idleTimeout } }, "load");
  for (const load of ["visible", null, [], { margin: "1px" }]) refusal({ site, load }, "load");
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
  assert.throws(() => parseCommandLine(["build", "--emit"]), /--emit/);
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
    ["explain", /^stato explain arrives in M3\.$/],
  ];
  for (const [command, message] of expected) {
    const { lines, io } = capture();
    assert.equal(await main([command], io), 1);
    assert.equal(lines.length, 1);
    assert.match(lines[0] ?? "", message);
  }
});
