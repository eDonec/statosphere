import assert from "node:assert/strict";
import { once } from "node:events";
import { existsSync, mkdirSync, readdirSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { describe, test } from "node:test";
import { fileURLToPath } from "node:url";
import { Worker } from "node:worker_threads";
import { isVisitsFile, parseCommandLine } from "../src/cli/args.ts";
import { main } from "../src/cli/main.ts";
import { loadConfig } from "../src/config/load.ts";
import { checkFolders, validateConfig } from "../src/config/validate.ts";
import { type Config, defineConfig } from "../src/index.ts";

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

test("csp merges over the defaults, removes a directive with false, and refuses what no browser would honour", () => {
  const site = "https://example.com";
  const defaults = validateConfig({ site }).csp;
  assert.deepEqual(validateConfig({ site, csp: { "connect-src": "'self' https://api.example.com", "form-action": false } }).csp, {
    ...(defaults as object),
    "connect-src": "'self' https://api.example.com",
    "form-action": false,
  });
  assert.equal(validateConfig({ site, csp: false }).csp, false);
  for (const csp of [true, "default-src 'self'", { "img-src": 1 }, { "Img-Src": "x" }, { "img-src": "a; script-src *" }, { "img-src": "a,b" }, { "img-src": "a\nb" }]) refusal({ site, csp }, "csp");
  for (const name of ["script-src", "script-src-elem", "default-src"]) refusal({ site, csp: { [name]: "'self' 'unsafe-inline'" } }, "csp");
});

test("budgets merge over the defaults and take whole numbers of bytes", () => {
  const site = "https://example.com";
  assert.deepEqual(validateConfig({ site, budgets: { pageJs: 9 } }).budgets, { component: 2048, pageJs: 9, pageHtml: 153600, captures: 20480 });
  for (const budgets of [{ pageCss: 1 }, { pageJs: -1 }, { pageJs: 1.5 }, { pageJs: "9" }, 9]) refusal({ site, budgets }, "budgets");
});

test("redirects take paths to paths or URLs, each path once and in no circle", () => {
  const site = "https://example.com";
  const redirects = { "/old/": "/new/?a=1#b", "/shop.html": "https://shop.example.com/" };
  assert.deepEqual(validateConfig({ site, redirects }).redirects, redirects);
  for (const wrong of [
    { old: "/new/" },
    { "//old": "/new/" },
    { "/old?x=1": "/new/" },
    { "/a/../b": "/new/" },
    { "/a/%2e%2e/b": "/new/" },
    { "/%E0%A4%A": "/new/" },
    { "/old/": "new" },
    { "/old/": "//evil.example" },
    { "/old/": "javascript:alert(1)" },
    { "/old/": 1 },
    { "/old/": "/a/", "/old": "/b/" },
    { "/old/": "/old" },
    { "/a/": "/b/", "/b/": "/a/" },
    { "/old/": "https://example.com/old/" },
    { "/old": "/old/index.html" },
    { "/old": "/a/", "/old/index.html": "/b/" },
    { "/a.html": "/new/", "/a.html/b": "/new/" },
    { "/blog/*": "/new/" },
    { "/blog/:slug": "/new/" },
    [],
  ]) {
    refusal({ site, redirects: wrong }, "redirects");
  }
  refusal({ site, urls: "file", redirects: { "/old": "/a/", "/old.html": "/b/" } }, "redirects");
  refusal({ site, base: "/docs/", redirects: { "/old/": "https://example.com/docs/old/" } }, "redirects");
  validateConfig({ site, base: "/docs/", redirects: { "/old/": "https://example.com/old/" } });
});

test("base is a path prefix alone", () => {
  for (const base of ["docs", "//docs/", "/a b/", "/a\n  X: 1/", "/a?b", "/a#b", "/a\\b", "/*"]) refusal({ site: "https://example.com", base }, "base");
});

test("scripts, entry and speculation take their own values, and an inline script has no entry file", () => {
  const site = "https://example.com";
  assert.equal(validateConfig({ site, scripts: "inline" }).scripts, "inline");
  assert.equal(validateConfig({ site, entry: "file" }).entry, "file");
  assert.equal(validateConfig({ site, speculation: true }).speculation, true);
  refusal({ site, scripts: "none" }, "scripts");
  refusal({ site, entry: "none" }, "entry");
  refusal({ site, speculation: "yes" }, "speculation");
  refusal({ site, scripts: "inline", entry: "file" }, "entry");
});

test("speculation takes a mode, and paths to leave out", () => {
  const site = "https://example.com";
  assert.equal(validateConfig({ site, speculation: "prerender" }).speculation, "prerender");
  for (const speculation of [{ mode: "prefetch" }, { mode: "prerender", except: ["/logout/", "/go/*", "/"] }, { mode: "prerender", except: [] }]) {
    assert.deepEqual(validateConfig(defineConfig({ site, speculation } as Config)).speculation, speculation);
  }
  for (const speculation of ["prefetch", null, [], {}, { mode: "eager" }, { except: ["/a/"] }, { mode: "prerender", paths: [] }, { mode: "prerender", except: "/a/" }]) refusal({ site, speculation }, "speculation");
  for (const path of ["logout", "//a", "https://example.com/a", "/a?b", "/a#b", "/a b", "/a\\b", 1]) refusal({ site, speculation: { mode: "prerender", except: [path] } }, "speculation");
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

test("two threads of one process load a config from files of their own", async () => {
  const root = join(repoRoot, ".tmp", "config-threads");
  rmSync(root, { recursive: true, force: true });
  mkdirSync(root, { recursive: true });
  writeFileSync(join(root, "stato.config.ts"), 'globalThis.loadedFrom = import.meta.url;\nexport default { site: "https://example.com" };\n');
  const load = new URL("../src/config/load.ts", import.meta.url).href;
  const code = `import(${JSON.stringify(load)}).then(({ loadConfig }) => loadConfig(${JSON.stringify(root)})).then(() => require("node:worker_threads").parentPort.postMessage(globalThis.loadedFrom));`;
  const loadedFrom = async (): Promise<unknown> => {
    const worker = new Worker(code, { eval: true });
    const [file] = await once(worker, "message");
    await worker.terminate();
    return file;
  };
  const [first, second] = [await loadedFrom(), await loadedFrom()];
  assert.match(String(first), /config-/);
  assert.notEqual(first, second);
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
  assert.deepEqual(parseCommandLine(["look", "/", "/films/", "--width", "390"]), {
    command: "look",
    positionals: ["/", "/films/"],
    flags: { width: 390 },
  });
  assert.deepEqual(parseCommandLine(["look", "visits.ts", "theme", "menu", "--report", "json"]), {
    command: "look",
    positionals: ["visits.ts", "theme", "menu"],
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
  assert.throws(() => parseCommandLine(["build", "--emit", "headers,cname"]), /cname/);
  assert.deepEqual(parseCommandLine(["build", "--emit", "headers,redirects"]).flags.emit, ["headers", "redirects"]);
  assert.throws(() => parseCommandLine(["build", "--nope"]), /--nope/);
  assert.throws(() => parseCommandLine(["build", "--report", "text"]), /--report/);
  assert.throws(() => parseCommandLine(["preview", "--level", "3"]), /--level/);
  for (const width of ["wide", "1", "390.5"]) assert.throws(() => parseCommandLine(["look", "--width", width]), /--width/);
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

for (const [argv, refused] of [
  [["build", "--port", "3"], "--port"],
  [["preview", "--emit", "headers"], "--emit"],
  [["explain", "Counter", "--level", "1"], "--level"],
  [["look", "/", "--port", "3"], "--port"],
  [["build", "extra"], "extra"],
] as const) {
  test(`${argv.join(" ")} is refused`, async () => {
    const { lines, io } = capture();
    assert.equal(await main(argv, io), 1);
    assert.equal(lines.length, 1);
    assert.ok(lines[0]?.startsWith(`stato ${argv[0]} takes `) && lines[0].includes(refused), lines[0]);
  });
}

test("--help and --version print to standard output and exit with code 0", async () => {
  const out: string[] = [];
  const io = { out: (line: string) => out.push(line), err: () => assert.fail("nothing goes to standard error") };
  assert.equal(await main(["build", "--help"], io), 0);
  assert.equal(await main(["--help"], io), 0);
  for (const name of ["dev", "build", "preview", "check", "guide", "explain"]) assert.match(out.join("\n"), new RegExp(`^  stato ${name}\\b`, "m"));
  out.length = 0;
  assert.equal(await main(["--version"], io), 0);
  assert.match(out.join("\n"), /^\d+\.\d+\.\d+$/);
});

test("a name that ends as a module is a file of visits, and with a slash before it only when there is one", () => {
  for (const name of ["visits.ts", "tools/a.mts", "../b.js", "./c.mjs"]) assert.equal(isVisitsFile(name), true, name);
  for (const name of ["/", "films", "/visits.ts", "/en/a.js", "a.tsx", "ts", "feed.xml"]) assert.equal(isVisitsFile(name), false, name);
  assert.equal(isVisitsFile(fileURLToPath(import.meta.url).replaceAll("\\", "/")), true);
});
