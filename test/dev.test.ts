import assert from "node:assert/strict";
import { EventEmitter } from "node:events";
import fs, { existsSync, mkdirSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { request } from "node:http";
import { syncBuiltinESMExports } from "node:module";
import { join, resolve } from "node:path";
import { after, before, describe, test } from "node:test";
import { setTimeout as delay } from "node:timers/promises";
import { pathToFileURL } from "node:url";
import { build } from "../src/build/index.ts";
import { createModelCache } from "../src/compiler/analyse/cache.ts";
import { startApi } from "../src/compiler/ts/session.ts";
import { defaults } from "../src/config/defaults.ts";
import { type BuildState, classify } from "../src/dev/classify.ts";
import { createEventStream } from "../src/dev/events.ts";
import { createRenderer } from "../src/dev/renderer.ts";
import type { PageInfo } from "../src/dev/page.ts";
import { findTarget, startDevServer } from "../src/dev/server.ts";
import { ignored, watchProject } from "../src/dev/watch.ts";
import type { Route } from "../src/router/routes.ts";
import { type DevProject, openDev } from "./helpers/dev.ts";
import { devFiles } from "./helpers/dev-site.ts";
import { removeSite, writeSite } from "./helpers/site.ts";
import { utilityFiles } from "./helpers/utility-css.ts";

const page = (file: string, pattern: string, params: string[] = []): Route => ({ kind: "page", pattern, file, layouts: [], params });

describe("the change classifier", () => {
  const state: BuildState = {
    routes: [page("src/pages/index.tsx", "/")],
    shell: "<html>",
    server: "a",
    chunks: new Map([["A_x", "/a-1.js"]]),
    codes: new Map([["A_x", "1"]]),
    stylesheets: new Map([["site.css", "/site-1.css"]]),
  };
  const cases: [string, Partial<BuildState>, string[]][] = [
    ["nothing", {}, []],
    ["server code", { server: "b" }, ["html"]],
    ["a client chunk", { codes: new Map([["A_x", "2"]]) }, ["component"]],
    ["only the file name of a chunk", { chunks: new Map([["A_x", "/a-2.js"]]) }, []],
    ["both variants", { server: "b", codes: new Map([["A_x", "2"]]) }, ["html", "component"]],
    ["a stylesheet", { stylesheets: new Map([["site.css", "/site-2.css"]]) }, ["css"]],
    ["a new component", { server: "b", codes: new Map([["A_x", "1"], ["B_y", "1"]]) }, ["html"]],
    ["the route list", { routes: [], server: "b" }, ["reload"]],
    ["the shell", { shell: "<html lang>", server: "b" }, ["reload"]],
  ];
  for (const [what, change, expected] of cases) {
    test(`${what} gives ${expected.join(" and ") || "no event"}`, () => {
      assert.deepEqual(classify(state, { ...state, ...change }).map((event) => event.type), expected);
    });
  }
});

test("the model cache drops a changed module and the modules compiled from types that reach it", () => {
  const cache = createModelCache();
  const add = (file: string, typed: boolean, ...imports: string[]): void => cache.set(file, { typed, imports, trees: [] });
  add("types.ts", false);
  add("mid.tsx", false, "types.ts");
  add("live.tsx", true, "mid.tsx");
  add("other.tsx", true);
  cache.invalidate(["types.ts"]);
  assert.deepEqual(["types.ts", "mid.tsx", "live.tsx", "other.tsx"].map((file) => cache.get(file) !== undefined), [false, true, false, true]);
});

test("the watcher ignores packages, output and dot files, and keeps .env files", () => {
  const root = resolve("site");
  const skip = (path: string): boolean => ignored(root, join(root, "dist"), join(root, ...path.split("/")));
  for (const path of ["node_modules/a.js", "src/node_modules/a.js", "dist/index.html", "dist.stato-new/a", ".git/HEAD", "src/.a.swp"]) assert.ok(skip(path), path);
  for (const path of ["src/a.tsx", ".env", ".env.local", "distance/a.md"]) assert.ok(!skip(path), path);
});

test("a request path finds its page in every form", () => {
  const routes = [page("src/pages/index.tsx", "/"), page("src/pages/about.tsx", "/about/")];
  const config = { ...defaults(), site: "https://x.test", base: "/docs/" };
  const url = (path: string): string | undefined => {
    const target = findTarget({ config, routes }, path);
    return target?.kind === "page" ? target.url : undefined;
  };
  for (const path of ["/docs/about/", "/docs/about", "/docs/about.html", "/docs/about/index.html"]) assert.equal(url(path), "/docs/about/", path);
  assert.equal(url("/docs"), "/docs/");
  assert.equal(url("/about/"), undefined);
});

const files: Readonly<Record<string, string>> = {
  "stato.config.ts": 'export default { site: "https://example.com" };\n',
  "tsconfig.json": JSON.stringify({
    compilerOptions: { jsx: "preserve", jsxImportSource: "statosphere", types: ["statosphere"], module: "esnext", moduleResolution: "bundler", resolveJsonModule: true, strict: true },
  }),
  "public/robots.txt": "User-agent: *\n",
  "content/note.md": "A note\n",
  "src/types.ts": "export interface Item { id: string }\n",
  "src/shape.ts": "export class Shape {}\nexport const shape = new Shape();\n",
  "src/data.ts": "export const token = Math.random();\nexport const calls = { paths: 0 };\n",
  "src/components/side.tsx": "export function Side() {\n  return <aside>side</aside>;\n}\n",
  "src/components/picker.tsx": [
    'import type { Item } from "../types.ts";',
    "export function Picker({ items }: { items: Item[] }) {",
    "  let picked = $state<string | number>(0);",
    "  return <div class=\"picker\">{items.map((item) => <button onClick={() => (picked = item.id)}>x</button>)}<output>{String(picked)}</output></div>;",
    "}",
    "",
  ].join("\n"),
  "src/pages/_layout.tsx": [
    'import "../site.css";',
    'import type { LayoutProps } from "statosphere";',
    "export default function Layout({ children }: LayoutProps) {",
    '  return <html lang="en"><head><meta charset="utf-8" /></head><body><nav>menu</nav>{children}</body></html>;',
    "}",
    "",
  ].join("\n"),
  "src/site.css": "body { margin: 0; }\n",
  "src/pages/index.tsx": [
    'import { Picker } from "../components/picker.tsx";',
    'import { Side } from "../components/side.tsx";',
    'import { Shape, shape } from "../shape.ts";',
    "export default function Index() {",
    '  return <main><h1>Home</h1><p id="same">{String(shape instanceof Shape)}</p><Side /><Picker items={[{ id: "7" }]} /></main>;',
    "}",
    "",
  ].join("\n"),
  "src/items.ts": 'export const items = ["one"];\n',
  "src/pages/posts/[id].json.ts": [
    'import { items } from "../../items.ts";',
    "export const paths = () => items.map((id) => ({ params: { id }, props: { text: id.toUpperCase() } }));",
    "export default ({ params, props, site, routes }: { params: { id: string }; props: { text: string }; site: string; routes: { url: string }[] }) =>",
    "  JSON.stringify([params.id, props.text, site, routes.map((route) => route.url)]);",
    "",
  ].join("\n"),
  "src/pages/posts/[...rest].json.ts": 'export const paths = () => [{ params: { rest: "late" } }];\nexport default () => "rest";\n',
  "src/pages/docs/[...path]/edit.tsx": 'export const paths = () => [{ params: { path: "a/b" } }];\nexport default ({ params }: { params: { path: string } }) => <main><p id="path">{params.path}</p></main>;\n',
  "src/pages/docs/[...path]/meta.json.ts": 'export const paths = () => [{ params: { path: "a/b" } }];\nexport default ({ params }: { params: { path: string } }) => params.path;\n',
  "src/pages/posts/[id].tsx": [
    'import { calls, token } from "../../data.ts";',
    "export function paths() {",
    "  calls.paths += 1;",
    '  return [{ params: { id: "one" } }];',
    "}",
    "export default function Post({ params }: { params: { id: string } }) {",
    '  return <main><h1>{params.id}</h1><p id="calls">{calls.paths}</p><p id="token">{token}</p></main>;',
    "}",
    "",
  ].join("\n"),
};

const text = async (project: DevProject, path: string): Promise<{ status: number; body: string; headers: Headers }> => {
  const response = await fetch(new URL(path, project.url), { redirect: "manual" });
  return { status: response.status, body: await response.text(), headers: response.headers };
};
const types = (events: readonly { type: string }[]): string[] => events.map((event) => event.type);
const byId = (html: string, id: string): string => new RegExp(`id="${id}">([^<]*)`).exec(html)?.[1] ?? "";

describe("the dev server", () => {
  let project: DevProject;
  let kill: () => void = () => undefined;
  before(async () => {
    project = await openDev(writeSite("dev-server", files), {
      session: {
        createApi: (cwd) => {
          const api = startApi(cwd);
          let dead = false;
          kill = () => {
            dead = true;
          };
          const wrapped = {
            batch: api.batch.bind(api),
            createSourceFile: api.createSourceFile.bind(api),
            parseConfigFile: api.parseConfigFile.bind(api),
            readConfigFile: api.readConfigFile.bind(api),
            close: () => api.close(),
            createSnapshot: (options: object) => wrap(api.createSnapshot(options as never)),
          };
          type Snapshot = ReturnType<typeof api.createSnapshot>;
          const wrap = (snapshot: Snapshot) => ({
            dispose: () => snapshot.dispose(),
            getConfiguredProject: snapshot.getConfiguredProject.bind(snapshot),
            update(options: Parameters<Snapshot["update"]>[0]) {
              if (dead) throw Object.assign(new Error("write EPIPE"), { code: "EPIPE" });
              return wrap(snapshot.update(options) as Snapshot);
            },
          });
          return wrapped as unknown as typeof api;
        },
      },
    });
  });
  after(async () => {
    await project.close();
    assert.ok(!existsSync(join(project.root, "node_modules", ".cache", "statosphere-dev", String(project.server.port))), "the cache folder is removed");
    removeSite("dev-server");
  });

  test("serves pages, public files and redirects, and 404 for the rest", async () => {
    const home = await text(project, "/");
    assert.equal(home.status, 200);
    assert.match(home.body, /<script type="module" src="\/_stato\/entry\.js\?t=\d+"><\/script>/);
    assert.equal((await text(project, "/robots.txt")).body, "User-agent: *\n");
    const other = await text(project, "/posts/one?a=1");
    assert.deepEqual([other.status, other.headers.get("location")], [302, "/posts/one/?a=1"]);
    assert.equal((await text(project, "/posts/two/")).status, 404);
    assert.equal((await text(project, "/%2e%2e/stato.config.ts")).status, 404);
    assert.equal((await text(project, "/src/pages/index.tsx")).status, 404);
  });

  test("serves the files of a non-HTML route with a param, and an edit to its data changes them", async () => {
    const one = await text(project, "/posts/one.json");
    assert.deepEqual([one.status, one.headers.get("content-type")], [200, "application/json"]);
    assert.deepEqual(JSON.parse(one.body).slice(0, 2), ["one", "ONE"]);
    assert.ok(JSON.parse(one.body)[3].includes("/posts/one/"));
    assert.equal((await text(project, "/posts/two.json")).status, 404);
    assert.equal((await text(project, "/posts/one.json/")).status, 404);
    assert.equal((await text(project, "/posts/late.json")).body, "rest");
    await project.after(() => project.edit("src/items.ts", '["one"]', '["one", "two"]'));
    assert.equal(JSON.parse((await text(project, "/posts/two.json")).body)[1], "TWO");
    await project.after(() => project.edit("src/items.ts", '["one", "two"]', '["one"]'));
    assert.equal((await text(project, "/posts/two.json")).status, 404);
  });

  test("serves a page and a file with a catch-all that is not last", async () => {
    const page = await text(project, "/docs/a/b/edit/");
    assert.deepEqual([page.status, byId(page.body, "path")], [200, "a/b"]);
    const file = await text(project, "/docs/a/b/meta.json");
    assert.deepEqual([file.status, file.body], [200, "a/b"]);
    assert.equal((await text(project, "/docs/a/edit/")).status, 404);
    assert.equal((await text(project, "/docs/a/meta.json")).status, 404);
  });

  test("?nojs has no script of the compiler's and forbids the rest", async () => {
    const { body, headers } = await text(project, "/?nojs");
    assert.doesNotMatch(body, /<script/);
    assert.match(headers.get("content-security-policy") ?? "", /^sandbox (?!.*allow-scripts)/);
  });

  test("refuses another Host, and a report from another origin", async () => {
    const status = await new Promise((done, fail) => {
      const { hostname, port } = new URL(project.url);
      request({ hostname, port, headers: { host: "evil.example" } }, (res) => done(res.resume().statusCode)).on("error", fail).end();
    });
    assert.equal(status, 403);
    const post = (headers: Record<string, string>): Promise<Response> =>
      fetch(new URL("_stato/report", project.url), { method: "POST", headers, body: "{}" });
    assert.equal((await post({ origin: "https://evil.example" })).status, 403);
    assert.equal((await post({})).status, 400);
  });

  test("a port in use names --port", async () => {
    await assert.rejects(startDevServer({ root: project.root, port: project.server.port, log: () => undefined }), /--port/);
  });

  test("an edit to a used-only-for-types module recompiles the live component", async () => {
    const button = async (): Promise<string> => /<button[^>]*>/.exec((await text(project, "/")).body)?.[0] ?? "";
    const chunk = async (): Promise<string> => {
      const entry = /src="([^"]*entry[^"]*)"/.exec((await text(project, "/")).body)?.[1] ?? "";
      const url = /from "([^"]*picker[^"]*)"/.exec((await text(project, entry)).body)?.[1] ?? "";
      return (await text(project, url)).body;
    };
    assert.match(await button(), /data-v="7"/);
    assert.doesNotMatch(await chunk(), /\+\$(el|hit)\.dataset\.v/);
    const events = await project.after(() => project.edit("src/types.ts", "id: string", "id: number"));
    assert.ok(types(events).includes("component"), types(events).join());
    assert.match(await chunk(), /\+\$(el|hit)\.dataset\.v/);
    await project.after(() => project.edit("src/types.ts", "id: number", "id: string"));
  });

  test("paths runs once until its module, or a file outside the graph, changes", async () => {
    const read = async (): Promise<[string, string]> => {
      const { body } = await text(project, "/posts/one/");
      return [byId(body, "calls"), byId(body, "token")];
    };
    const first = await read();
    assert.deepEqual(await read(), first);
    assert.deepEqual(types(await project.after(() => project.edit("src/components/side.tsx", "side<", "aside<"))), ["html"]);
    assert.deepEqual(await read(), first);
    await project.after(() => project.edit("src/pages/posts/[id].tsx", "<h1>", "<h1 class=\"a\">"));
    assert.deepEqual(await read(), [String(Number(first[0]) + 1), first[1]]);
    assert.deepEqual(types(await project.after(() => project.write("content/note.md", "Another note\n"))), ["reload"]);
    const fresh = await read();
    assert.equal(fresh[0], "1");
    assert.notEqual(fresh[1], first[1]);
  });

  test("instanceof still holds after an edit to another module", async () => {
    await project.after(() => project.edit("src/pages/index.tsx", "Home", "Start"));
    assert.equal(byId((await text(project, "/")).body, "same"), "true");
  });

  test("an error in a module keeps the last good page and clears with the next good build", async () => {
    const good = (await text(project, "/")).body.replace(/t=\d+/, "");
    const failing = await project.after(() => project.edit("src/components/picker.tsx", "(picked = item.id)", "picked.push(1)"));
    assert.deepEqual(types(failing), ["error"]);
    assert.match(JSON.stringify(failing[0]?.data.errors), /SS\d{4} {2}src\/components\/picker\.tsx/);
    assert.equal((await text(project, "/")).body.replace(/t=\d+/, ""), good);
    const fixed = await project.after(() => project.edit("src/components/picker.tsx", "picked.push(1)", "(picked = item.id)"));
    assert.deepEqual(fixed[0]?.data.errors, []);
  });

  test("an error found only in the client build keeps the last good page too", async () => {
    const before = (await text(project, "/")).body.replace(/t=\d+/, "");
    const failing = await project.after(() => project.write("src/components/picker.tsx", `import { cwd } from "node:process";\n${(files["src/components/picker.tsx"] ?? "").replace("(picked = item.id)", "(picked = cwd())").replace('"picker"', '"changed"')}`));
    assert.match(JSON.stringify(failing[0]?.data.errors), /SS1134/);
    assert.equal((await text(project, "/")).body.replace(/t=\d+/, ""), before);
    await project.after(() => project.write("src/components/picker.tsx", files["src/components/picker.tsx"] ?? ""));
  });

  test("an error thrown while rendering is an error page, and goes away with the edit that fixes it", async () => {
    await project.after(() => project.edit("src/components/side.tsx", "return <aside", "if (Math.random() < 2) throw new Error(\"no side\");\n  return <aside"));
    const { status, body } = await text(project, "/");
    assert.equal(status, 500);
    assert.match(body, /no side/);
    await project.after(() => project.edit("src/components/side.tsx", "if (Math.random() < 2) throw new Error(\"no side\");\n", ""));
    assert.equal((await text(project, "/")).status, 200);
  });

  test("a page can be added, renamed and removed", async () => {
    assert.deepEqual(types(await project.after(() => project.write("src/pages/new.tsx", 'import { Side } from "../components/side.tsx";\nexport default function New() {\n  return <main><Side /></main>;\n}\n'))), ["reload"]);
    assert.equal((await text(project, "/new/")).status, 200);
    assert.deepEqual(types(await project.after(() => project.remove("src/pages/new.tsx"))), ["reload"]);
    assert.equal((await text(project, "/new/")).status, 404);
  });

  test("a page asked for in the moment it is written is found, and one that was deleted is not", async () => {
    const page = (name: string): string => `export default function Page() {\n  return <main>${name}</main>;\n}\n`;
    const write = (name: string): void => writeFileSync(join(project.root, "src/pages", `${name}.tsx`), page(name));
    write("early");
    const early = await text(project, "/early/");
    assert.deepEqual([early.status, early.body.includes("<main>early</main>")], [200, true]);
    rmSync(join(project.root, "src/pages/early.tsx"));
    write("later");
    assert.deepEqual((await Promise.all(["/later/", "/later/"].map((path) => text(project, path)))).map(({ status }) => status), [200, 200]);
    assert.equal((await text(project, "/early/")).status, 404);
    project.edit("src/items.ts", '["one"]', '["one", "two"]');
    assert.equal((await text(project, "/posts/two.json")).status, 200);
    await project.after(() => {
      project.edit("src/items.ts", '["one", "two"]', '["one"]');
      project.remove("src/pages/later.tsx");
    });
    assert.equal((await text(project, "/posts/two.json")).status, 404);
  });

  test("a new page is found when the system never tells of it", async (t) => {
    const watch = t.mock.method(fs, "watch", () => Object.assign(new EventEmitter(), { close: () => {} }));
    syncBuiltinESMExports();
    const deaf = await openDev(writeSite("dev-deaf", files));
    try {
      assert.ok(watch.mock.callCount() > 0);
      deaf.write("src/components/word.tsx", 'export const word = "heard";\n');
      deaf.write("src/pages/heard.tsx", 'import { word } from "../components/word.tsx";\nexport default function Page() {\n  return <main>{word}</main>;\n}\n');
      const { status, body } = await text(deaf, "/heard/");
      assert.deepEqual([status, body.includes("<main>heard</main>")], [200, true]);

      const { readdir } = fs.promises;
      let late: ReturnType<typeof text> | undefined;
      t.mock.method(fs.promises, "readdir", async (dir: string, options: { withFileTypes: true }) => {
        const found = await readdir(dir, options);
        if (late === undefined && dir === join(deaf.root, "src/pages")) {
          deaf.write("src/pages/late.tsx", "export default function Page() {\n  return <main>late</main>;\n}\n");
          late = text(deaf, "/late/");
          await delay(50);
        }
        return found;
      });
      syncBuiltinESMExports();
      assert.equal((await text(deaf, "/nothing/")).status, 404);
      assert.equal((await late)?.status, 200, "a page written while a look runs");
    } finally {
      t.mock.restoreAll();
      syncBuiltinESMExports();
      await deaf.close();
      removeSite("dev-deaf");
    }
  });

  test("many requests for nothing at once share a look at the disk", async (t) => {
    const reads = t.mock.method(fs.promises, "readdir");
    syncBuiltinESMExports();
    try {
      assert.equal((await text(project, "/nothing/")).status, 404);
      const one = reads.mock.callCount();
      assert.ok(one > 0);
      const from = performance.now();
      const all = await Promise.all(
        Array.from({ length: 40 }, async (_, at) => {
          await delay(at * 3);
          return text(project, `/nothing/${at}/`);
        }),
      );
      assert.ok(all.every(({ status }) => status === 404));
      const looks = (reads.mock.callCount() - one) / one;
      const spent = performance.now() - from;
      assert.ok(looks <= 1 + spent / 50, `${looks} looks in ${spent} ms`);
    } finally {
      reads.mock.restore();
      syncBuiltinESMExports();
    }
  });

  test("a page does not wait for the looks that requests for nothing start", async (t) => {
    const many = Array.from({ length: 2000 }, (_, at) => [`content/d${at % 40}/e${at % 7}/f${at}.md`, `# ${at}\n`]);
    const large = await openDev(writeSite("dev-large", { ...files, ...Object.fromEntries(many) }));
    const isMany = (path: unknown): boolean => /f\d+\.md$/.test(String(path));
    const { stat } = fs.promises;
    const held: (() => void)[] = [];
    let isHeld = (): void => undefined;
    t.mock.method(fs.promises, "stat", async (path: string) => {
      if (isMany(path)) {
        await new Promise<void>((go) => {
          held.push(go);
          isHeld();
        });
      }
      return stat(path);
    });
    const atOnce = t.mock.method(fs, "statSync");
    syncBuiltinESMExports();
    try {
      let isMissed = false;
      const missed = text(large, "/nothing/").finally(() => {
        isMissed = true;
        isHeld();
      });
      const steps: number[] = [];
      while (!isMissed) {
        if (held.length === 0) await new Promise<void>((go) => (isHeld = go));
        if (isMissed) break;
        assert.equal((await fetch(new URL("/", large.url), { signal: AbortSignal.timeout(10_000) })).status, 200);
        assert.equal(isMissed, false);
        steps.push(held.length);
        for (const go of held.splice(0)) go();
      }
      assert.equal((await missed).status, 404);
      assert.equal(steps.reduce((sum, one) => sum + one, 0), many.length);
      assert.ok(Math.max(...steps) <= 32, `${Math.max(...steps)} files in one step`);
      assert.equal(atOnce.mock.calls.filter(({ arguments: [path] }) => isMany(path)).length, 0);
    } finally {
      t.mock.restoreAll();
      syncBuiltinESMExports();
      for (const go of held) go();
      await large.close();
      removeSite("dev-large");
    }
  });

  test("the root layout reloads for its shell and not for its content", async () => {
    assert.deepEqual(types(await project.after(() => project.edit("src/pages/_layout.tsx", "menu", "the menu"))), ["html"]);
    assert.deepEqual(types(await project.after(() => project.edit("src/pages/_layout.tsx", "<body>", '<body class="x">'))), ["reload"]);
  });

  test("the compiler exiting between two edits does not stop the next one", async () => {
    kill();
    await project.after(() => project.edit("src/pages/index.tsx", "Start", "After"));
    assert.match((await text(project, "/")).body, /<h1>After<\/h1>/);
  });

  test("a build beside the dev server neither reloads it nor removes its files", async () => {
    const seen = project.events.length;
    assert.ok((await build({ root: project.root, workers: 1 })).ok);
    await project.after(() => project.write("content/note.md", "After the build\n"));
    assert.deepEqual(types(project.events.slice(seen)), ["reload"]);
    assert.equal((await text(project, "/")).status, 200);
  });
});

describe("a CSS plugin that reads class names in other files, in dev", () => {
  let project: DevProject;
  const side = "src/components/side.tsx";
  before(async () => {
    project = await openDev(writeSite("dev-utilities", { ...files, ...utilityFiles }));
  });
  after(async () => {
    await project.close();
    removeSite("dev-utilities");
  });

  const css = async (): Promise<string> => {
    const href = /<link rel="stylesheet" href="([^"]+)">/.exec((await text(project, "/")).body)?.[1] ?? "";
    return (await text(project, href)).body;
  };

  test("a new class in a .tsx file updates the stylesheet and sends css", async () => {
    assert.doesNotMatch(await css(), /u-red/);
    assert.deepEqual(types(await project.after(() => project.edit(side, "<aside>", '<aside class="u-red">'))), ["css", "html"]);
    assert.match(await css(), /\.u-red/);
  });

  test("a .tsx edit that leaves the generated CSS unchanged sends no css", async () => {
    assert.deepEqual(types(await project.after(() => project.edit(side, "side<", "other<"))), ["html"]);
  });

  test("an edit to a scanned file no module imports rebuilds the stylesheet and reloads", async () => {
    await project.after(() => project.write("src/notes.md", "Nothing yet\n"));
    assert.doesNotMatch(await css(), /u-teal/);
    assert.deepEqual(types(await project.after(() => project.write("src/notes.md", "Now u-teal\n"))), ["reload"]);
    assert.match(await css(), /\.u-teal/);
  });

  test("a plugin error after such an edit is shown, and fixing the file clears it with a reload", async () => {
    const good = await css();
    assert.deepEqual(types(await project.after(() => project.write("src/notes.md", "u-throw\n"))), ["error"]);
    assert.equal(await css(), good);
    assert.deepEqual(types(await project.after(() => project.write("src/notes.md", "u-olive\n"))), ["reload"]);
    assert.match(await css(), /\.u-olive/);
  });

  for (const [how, name, message] of [
    ["thrown", "u-throw", /the utilities plugin threw/],
    ["returned", "u-fail", /the utilities plugin failed/],
  ] as const) {
    test(`an error ${how} by the plugin is shown, the last good build stays, and a fix clears it`, async () => {
      const good = await css();
      const failing = await project.after(() => project.edit(side, "u-red", name));
      assert.deepEqual(types(failing), ["error"]);
      assert.match(JSON.stringify(failing[0]?.data.errors), message);
      assert.equal(await css(), good);
      assert.match((await text(project, "/")).body, /class="u-red"/);
      const fixed = await project.after(() => project.edit(side, name, "u-red"));
      assert.deepEqual(fixed[0]?.data.errors, []);
      assert.equal(await css(), good);
    });
  }
});

describe("the dev server after a failure or an unusual edit", () => {
  let project: DevProject;
  const extra = {
    ...files,
    "src/one.css": "p { color: red; }\n",
    "src/two.css": "p { color: blue; }\n",
    "src/price.ts": "export type Price = number;\nexport const free: Price = 0;\n",
    "src/entry.ts": 'import type { Price } from "./price.ts";\nexport interface Entry { price: Price }\n',
    "src/deep.ts": "export const deep = (): number => 1;\n",
    "src/mid.ts": 'import { deep } from "./deep.ts";\nexport const mid = (): number => deep();\n',
    "src/components/tag.tsx": [
      'import type { Entry } from "../entry.ts";',
      'import { mid } from "../mid.ts";',
      "export function Tag({ entries }: { entries: Entry[] }) {",
      "  let last = $state<string | number>(0);",
      "  return <div class=\"tag\">{entries.map((entry) => <button onClick={() => (last = entry.price)}>x</button>)}<i onClick={() => (last = mid())}>m</i><output>{String(last)}</output></div>;",
      "}",
      "",
    ].join("\n"),
    "src/pages/tag.tsx": 'import { Tag } from "../components/tag.tsx";\nimport { free } from "../price.ts";\nexport default function Page() {\n  return <main><Tag entries={[{ price: free }]} /></main>;\n}\n',
    "src/pages/my page.tsx": "export default function Page() {\n  return <main>spaced</main>;\n}\n",
    "src/pages/\u65e5\u672c.tsx": "export default function Page() {\n  return <main>named</main>;\n}\n",
    "src/pages/404.tsx": "export default function Lost() {\n  return <main>lost</main>;\n}\n",
  };
  before(async () => {
    project = await openDev(writeSite("dev-failures", extra));
  });
  after(async () => {
    await project.close();
    removeSite("dev-failures");
  });
  const restore = (file: keyof typeof extra | string): Promise<unknown> => project.after(() => project.write(file, (extra as Record<string, string>)[file] ?? ""));
  const side = "src/components/side.tsx";

  for (const [what, broken] of [
    ["a compile error", "export function Side() {\n  let n = $state([0]);\n  return <aside onClick={() => n.push(1)}>{n.length}</aside>;\n}\n"],
    ["a syntax error", "export function Side() {\n  return <aside>side</aside;\n}\n"],
  ] as const) {
    test(`${what} in a module nothing imports any more is gone with the import`, async () => {
      assert.deepEqual(types(await project.after(() => project.write(side, broken))), ["error"]);
      const events = await project.after(() => project.write("src/pages/index.tsx", "export default function Index() {\n  return <main>alone</main>;\n}\n"));
      assert.deepEqual(events[0]?.data.errors, []);
      assert.match((await text(project, "/")).body, /alone/);
      await restore(side);
      await restore("src/pages/index.tsx");
    });
  }

  test("a syntax error is shown at its own line of the source", async () => {
    const events = await project.after(() => project.write(side, "\n\nexport function Side() {\n  let shut = $state(false);\n  return <aside onClick={() => (shut = = !shut)}>{String(shut)}</aside>;\n}\n"));
    assert.match(JSON.stringify(events[0]?.data.errors), /src\/components\/side\.tsx:5:40.*shut = = !shut/);
    await restore(side);
  });

  test("the edit that fixes a crash of the render worker is applied at once", async () => {
    await project.after(() => project.edit(side, "return", 'Promise.reject(new Error("late"));\n  return'));
    await text(project, "/");
    await new Promise((done) => setTimeout(done, 100));
    assert.deepEqual(types(await project.after(() => project.edit(side, 'Promise.reject(new Error("late"));\n  ', ""))), ["html"]);
    assert.equal((await text(project, "/")).status, 200);
  });

  test("the last good build outlives a new worker while a new page does not compile", async () => {
    await project.after(() => project.write("src/pages/broken.tsx", "export default function Page() {\n  return <main className=\"a\">x</main>;\n}\n"));
    await project.after(() => project.write("content/note.md", "Changed\n"));
    assert.equal((await text(project, "/")).status, 200);
    await project.after(() => project.remove("src/pages/broken.tsx"));
  });

  test("the last good build outlives many server builds whose CSS fails", async () => {
    await project.after(() => project.write("src/site.css", '@import "./missing.css";\n'));
    for (const word of ["a", "b", "c", "d"]) await project.after(() => project.write(side, (files[side] ?? "").replace("side<", `${word}<`)));
    await project.after(() => project.write("content/note.md", "Changed again\n"));
    assert.equal((await text(project, "/")).status, 200);
    await restore("src/site.css");
    await restore(side);
  });

  test("swapping two stylesheet imports sends html", async () => {
    const layout = "src/pages/_layout.tsx";
    await project.after(() => project.edit(layout, 'import "../site.css";', 'import "../one.css";\nimport "../two.css";'));
    assert.deepEqual(types(await project.after(() => project.edit(layout, 'import "../one.css";\nimport "../two.css";', 'import "../two.css";\nimport "../one.css";'))), ["html"]);
    await restore(layout);
  });

  test("a type reached through two type-only imports recompiles the live component", async () => {
    const chunk = async (): Promise<string> => {
      const entry = /src="([^"]*entry[^"]*)"/.exec((await text(project, "/tag/")).body)?.[1] ?? "";
      const url = /from "([^"]*tag[^"]*)"/.exec((await text(project, entry)).body)?.[1] ?? "";
      return (await text(project, url)).body;
    };
    assert.match(await chunk(), /\+\$(el|hit)\.dataset\.v/);
    await project.after(() => project.write("src/price.ts", 'export type Price = string;\nexport const free: Price = "abc";\n'));
    assert.doesNotMatch(await chunk(), /\+\$(el|hit)\.dataset\.v/);
    await restore("src/price.ts");
  });

  test("an edit to the type of a tag held in a variable recompiles the static page that uses it", async () => {
    await project.after(() => {
      project.write("src/level.ts", 'export type Level = "h1" | "h2";\n');
      project.write("src/levels.ts", 'export type { Level } from "./level.ts";\n');
      project.write(
        "src/pages/level.tsx",
        'import type { Level } from "../levels.ts";\nconst Tag = "h2" as Level;\nexport default function Page() {\n  return <main><Tag>Level</Tag></main>;\n}\n',
      );
    });
    assert.match((await text(project, "/level/")).body, /<h2>Level<\/h2>/);
    const events = await project.after(() => project.edit("src/level.ts", '"h1" | "h2"', "string"));
    assert.match(JSON.stringify(events), /SS1013/);
    await project.after(() => project.edit("src/level.ts", "string", '"h1" | "h2"'));
    assert.match((await text(project, "/level/")).body, /<h2>Level<\/h2>/);
    await project.after(() => project.remove("src/pages/level.tsx"));
  });

  test("an edit looks no import up again whose files are as they were", async (t) => {
    const parts = Array.from({ length: 12 }, (_, n) => `Part${n}`);
    await project.after(() => {
      for (const name of parts) project.write(`src/parts/${name}.tsx`, `export function ${name}() {\n  return <p>${name} old</p>;\n}\n`);
      project.write(
        "src/pages/parts.tsx",
        `${parts.map((name) => `import { ${name} } from "../parts/${name}.tsx";`).join("\n")}\nconst all = [${parts.join(", ")}];\nexport default function Page() {\n  return <main>{all.map((Part) => <Part />)}</main>;\n}\n`,
      );
    });
    const asked = t.mock.method(realpathSync, "native");
    await project.after(() => project.edit("src/parts/Part0.tsx", "old", "new"));
    assert.match((await text(project, "/parts/")).body, /Part0 new.*Part1 old/);
    const files = asked.mock.calls.map(({ arguments: [path] }) => String(path)).filter((path) => path.includes("Part"));
    assert.ok(files.length <= 1, files.join("\n"));
    await project.after(() => project.remove("src/pages/parts.tsx"));
    await project.after(() => project.remove("src/parts"));
  });

  test("a stylesheet imported deep below a handler's module is linked", async () => {
    await project.after(() => project.write("src/deep.ts", `import "./one.css";\n${extra["src/deep.ts"]}`));
    const hrefs = [...(await text(project, "/tag/")).body.matchAll(/stylesheet" href="([^"]+)"/g)].map((match) => match[1] ?? "");
    const sheets = await Promise.all(hrefs.map(async (href) => (await text(project, href)).body));
    assert.match(sheets.join(""), /color: ?red/);
    await restore("src/deep.ts");
  });

  test("a page whose name needs encoding is served, and redirected to once", async () => {
    for (const [path, body] of [["/my%20page/", /spaced/], ["/%E6%97%A5%E6%9C%AC/", /named/]] as const) {
      const page = await text(project, path);
      assert.equal(page.status, 200, path);
      assert.match(page.body, body);
      const short = await text(project, path.slice(0, -1));
      assert.deepEqual([short.status, short.headers.get("location")], [302, path]);
    }
  });

  test("a data file saved together with a new module reloads the page", async () => {
    const events = await project.after(() => {
      project.write("content/note.md", "Together\n");
      project.write("src/helper.ts", "export const helper = 1;\n");
    });
    assert.deepEqual(types(events), ["reload"]);
  });

  test("a .json file nothing imports reloads the page", async () => {
    await project.after(() => project.write("content/data.json", "{}\n"));
    assert.deepEqual(types(await project.after(() => project.write("content/data.json", '{ "a": 1 }\n'))), ["reload"]);
  });

  test("a .json file read for its type recompiles the live component", async () => {
    const chunk = async (): Promise<string> => {
      const entry = /src="([^"]*entry[^"]*)"/.exec((await text(project, "/numbers/")).body)?.[1] ?? "";
      const url = /from "([^"]*numbers[^"]*)"/.exec((await text(project, entry)).body)?.[1] ?? "";
      return (await text(project, url)).body;
    };
    await project.after(() => {
      project.write("src/numbers.json", '[{ "v": 1 }]\n');
      project.write("src/components/numbers.tsx", 'import type list from "../numbers.json";\nexport function Numbers({ items }: { items: typeof list }) {\n  let last = $state<string | number>(0);\n  return <div>{items.map((item) => <button onClick={() => (last = item.v)}>x</button>)}<output>{String(last)}</output></div>;\n}\n');
      project.write("src/pages/numbers.tsx", 'import { Numbers } from "../components/numbers.tsx";\nimport list from "../numbers.json";\nexport default function Page() {\n  return <main><Numbers items={list} /></main>;\n}\n');
    });
    assert.match(await chunk(), /\+\$(el|hit)\.dataset\.v/);
    await project.after(() => project.write("src/numbers.json", '[{ "v": "one" }]\n'));
    assert.doesNotMatch(await chunk(), /\+\$(el|hit)\.dataset\.v/);
  });

  test("a chunk's source map is served with the source", async () => {
    const entry = /src="([^"]*entry[^"]*)"/.exec((await text(project, "/")).body)?.[1] ?? "";
    const url = /from "([^"]*picker[^"]*)"/.exec((await text(project, entry)).body)?.[1] ?? "";
    const map = JSON.parse((await text(project, `${url}.map`)).body) as { sources: string[] };
    assert.ok(map.sources.some((source) => source.endsWith("src/components/picker.tsx")));
  });

  test("a page the server no longer remembers reloads itself", async () => {
    assert.equal((await text(project, "/_stato/entry.js?t=999999")).body, "location.reload();\n");
  });

  test("paths runs again when a module the page imports changes, and is named in the log when slow", async () => {
    const calls = async (): Promise<string> => byId((await text(project, "/posts/one/")).body, "calls");
    const first = Number(await calls());
    await project.after(() => project.write("src/data.ts", `${files["src/data.ts"]}export const more = 1;\n`));
    assert.equal(await calls(), "1");
    assert.ok(first >= 1);
    await project.after(() => project.edit("src/pages/posts/[id].tsx", "export function paths() {", "export async function paths() {\n  await new Promise((done) => setTimeout(done, 150));"));
    await calls();
    assert.match(project.log.join("\n"), /`paths` in src\/pages\/posts\/\[id\]\.tsx took \d+ ms/);
    await restore("src/data.ts");
  });

  test("an edit to the config or to tsconfig.json reopens the site", async () => {
    assert.deepEqual(types(await project.after(() => project.write("stato.config.ts", 'export default { site: "https://example.com", assetsDir: "_other" };\n'))), ["reload"]);
    assert.match((await text(project, "/")).body, /src="\/_other\/entry\.js/);
    assert.deepEqual(types(await project.after(() => project.write("stato.config.ts", files["stato.config.ts"] ?? ""))), ["reload"]);
    assert.deepEqual(types(await project.after(() => project.write("tsconfig.json", `${files["tsconfig.json"]}\n`))), ["reload"]);
    assert.equal((await text(project, "/")).status, 200);
  });

  test("a page asked for while it is being built is served, not a 404", async () => {
    let early: Promise<{ status: number }> | undefined;
    await project.after(() => {
      project.write("src/pages/fresh.tsx", "export default function Page() {\n  return <main>fresh</main>;\n}\n");
      setTimeout(() => {
        early = text(project, "/fresh/");
      }, 70);
    });
    assert.equal((await early)?.status, 200);
  });

  test("?nojs has no script on an error page either", async () => {
    await project.after(() => project.edit(side, "return", 'if (Math.random() < 2) throw new Error("no side");\n  return'));
    const page = await text(project, "/?nojs");
    assert.equal(page.status, 500);
    assert.doesNotMatch(page.body, /<script/);
    assert.match(page.headers.get("content-security-policy") ?? "", /^sandbox /);
    await restore(side);
  });

  test("a report cannot write control characters to the terminal", async () => {
    await project.after(() => {
      project.write("src/components/rows.tsx", 'export function Rows() {\n  let rows = $state(["a"]);\n  return <ul onClick={() => (rows = [])}>{rows.map((row) => <li key={row}>{row}</li>)}</ul>;\n}\n');
      project.write("src/pages/rows.tsx", 'import { Rows } from "../components/rows.tsx";\nexport default function Page() {\n  return <main><Rows /></main>;\n}\n');
    });
    const picker = /data-c="(Picker_\w+)"/.exec((await text(project, "/")).body)?.[1];
    const rows = /data-c="(Rows_\w+)"/.exec((await text(project, "/rows/")).body)?.[1];
    assert.ok(picker !== undefined && rows !== undefined);
    const seen = project.log.length;
    for (const [code, component] of [["SS4001", picker], ["SS4003", picker], ["SS4005", rows]]) {
      await fetch(new URL("_stato/report", project.url), { method: "POST", body: JSON.stringify({ code, component, index: 0, values: ["\u001b[2J\u009b2J\nBuilt in 3 ms", "\u001b"] }) });
    }
    const logged = project.log.slice(seen).join("");
    assert.match(logged, /SS4005/);
    assert.ok([...logged].every((char) => char === "\n" || (char >= " " && !(char >= "\u007f" && char <= "\u009f"))), JSON.stringify(logged));
    assert.doesNotMatch(logged, /^Built in 3 ms/m);
  });
});

describe("lazy components and behaviours in dev", () => {
  let project: DevProject;
  const toggle = "src/components/toggle.tsx";
  const lazyFiles: Readonly<Record<string, string>> = {
    ...devFiles,
    "stato.config.ts": 'export default { site: "https://example.com", load: { idleTimeout: 50 } };\n',
    [toggle]: "export function Toggle() {\n  let on = $state(false);\n  return <button aria-pressed={on} onClick={() => (on = !on)}>x</button>;\n}\n",
    "src/components/index.ts": 'export * from "./toggle.tsx";\n',
    "src/components/spin.client.ts": 'import "./spin.css";\nexport default (root: HTMLElement) => {\n  root.title = "one";\n};\n',
    "src/components/spin.css": ".spin { color: red; }\n",
    "src/pages/index.tsx":
      'import { Toggle } from "../components/index.ts";\nimport spin from "../components/spin.client.ts";\nexport default function Home() {\n  return <main><Toggle load="visible" /><p use={spin} class="spin">x</p><p use={spin} load="idle">y</p><p {...{ use: spin, id: "spread" }}>z</p></main>;\n}\n',
  };
  before(async () => {
    project = await openDev(writeSite("dev-lazy", lazyFiles));
  });
  after(async () => {
    await project.close();
    removeSite("dev-lazy");
  });
  const info = async (query = "") => JSON.parse((await text(project, `/_stato/page?path=/${query}`)).body) as PageInfo;

  test("the entry imports eager chunks only, and the page's record holds the URL of each lazy one", async () => {
    const home = (await text(project, "/")).body;
    const entry = (await text(project, /src="([^"]*entry[^"]*)"/.exec(home)?.[1] ?? "")).body;
    assert.match(entry, /^import c0 from ".*spin_client-/m);
    assert.doesNotMatch(entry, /from ".*toggle-/);
    const { components, load } = await info();
    const [lazy = ["", { url: "", eager: true }], eager = ["", { url: "", eager: false }]] = Object.entries(components).sort();
    assert.match(lazy[0], /^Toggle_[a-z]{4}$/);
    assert.match(lazy[1].url, /toggle-[A-Z0-9]{8}\.js$/);
    assert.equal(lazy[1].eager, false);
    assert.match(eager[0], /^spin_[a-z]{4}$/);
    assert.equal(eager[1].eager, true);
    assert.deepEqual(load, { visibleMargin: "200px", idleTimeout: 50 });
    assert.match(home, /<link rel="stylesheet" href="[^"]*spin[^"]*\.css">/);
    assert.match(home, /<p id="spread" data-c="spin_[a-z]{4}">z<\/p>/);
  });

  test("an edit to a behaviour sends component for its id", async () => {
    const events = await project.after(() => project.edit("src/components/spin.client.ts", '"one"', '"two"'));
    assert.deepEqual(types(events), ["component"]);
    assert.match(JSON.stringify(events[0]?.data), /"id":"spin_[a-z]{4}"/);
  });

  test("a component that turns static, behind a re-export, is SS1210 in the page that puts load on it", async () => {
    const failing = await project.after(() => project.write(toggle, "export function Toggle() {\n  return <button>x</button>;\n}\n"));
    assert.match(JSON.stringify(failing[0]?.data.errors), /SS1210 {2}src\/pages\/index\.tsx/);
    const fixed = await project.after(() => project.write(toggle, lazyFiles[toggle] ?? ""));
    assert.deepEqual(types(fixed), ["error"]);
  });
});

test("the render worker is restarted after 50 loads", async () => {
  const root = writeSite("dev-recycle", { "entry.mjs": "export const routes = {};\n" });
  const log: string[] = [];
  const renderer = createRenderer((line) => log.push(line));
  try {
    const site = { site: "https://x.test", base: "/", urls: "directory", assetsDir: "_stato", routes: [] } as const;
    const entry = { entryUrl: pathToFileURL(join(root, "entry.mjs")).href, chunks: new Map<string, string>() };
    for (let load = 0; load < 50; load += 1) await renderer.load(entry, site);
    assert.deepEqual(log, []);
    await renderer.load(entry, site);
    assert.match(log.join(), /Restarting the render worker after 50 rebuilds/);
  } finally {
    await renderer.recycle();
    removeSite("dev-recycle");
  }
});

test("an event stream closed before it is added is not kept", () => {
  const stream = createEventStream("id");
  let writes = 0;
  const res = { destroyed: true, writeHead: () => undefined, write: () => (writes += 1), on: () => undefined, end: () => undefined };
  stream.add(res as never, { type: "html" }, 1);
  stream.send([{ type: "html" }], 2);
  assert.equal(writes, 0);
});

test("a look that runs when the watcher is closed reads no further", async (t) => {
  const root = writeSite("dev-closed", Object.fromEntries(Array.from({ length: 300 }, (_, at) => [`content/${at}.md`, "a"])));
  const watcher = watchProject({ root, outDir: () => join(root, "dist"), onChange: () => assert.fail("a change"), onError: (error) => assert.fail(error) });
  const { stat } = fs.promises;
  const reads = t.mock.method(fs.promises, "stat", (path: string) => {
    watcher.close();
    return stat(path);
  });
  syncBuiltinESMExports();
  try {
    await watcher.look();
    assert.ok(reads.mock.callCount() > 0 && reads.mock.callCount() < 100, `${reads.mock.callCount()} files read`);
  } finally {
    t.mock.restoreAll();
    syncBuiltinESMExports();
    removeSite("dev-closed");
  }
});

test("a folder replaced within one collection is still watched", async () => {
  const root = writeSite("dev-watch", { "src/components/a.ts": "1" });
  const batches: string[][] = [];
  const watcher = watchProject({
    root,
    outDir: () => join(root, "dist"),
    onChange: ({ added, changed, removed }) => batches.push([...added, ...changed, ...removed].map((file) => file.slice(root.length + 1).replaceAll("\\", "/"))),
    onError: (error) => assert.fail(error),
  });
  const seen = async (count: number): Promise<void> => {
    const end = Date.now() + 5000;
    while (batches.length < count && Date.now() < end) await new Promise((done) => setTimeout(done, 10));
  };
  try {
    await new Promise((done) => setTimeout(done, 100));
    const dir = join(root, "src", "components");
    rmSync(dir, { recursive: true });
    mkdirSync(dir);
    writeFileSync(join(dir, "a.ts"), "22");
    await seen(1);
    await new Promise((done) => setTimeout(done, 150));
    const count = batches.length;
    assert.ok(count > 0);
    writeFileSync(join(dir, "a.ts"), "333");
    await seen(count + 1);
    assert.deepEqual(batches.slice(count), [["src/components/a.ts"]]);
  } finally {
    watcher.close();
    removeSite("dev-watch");
  }
});

test("dev makes components wait for the stylesheets where the build does", async () => {
  const root = writeSite("dev-styles-first", {
    ...devFiles,
    "src/look.css": "p { color: red; }\n",
    "src/pages/index.tsx": 'import "../look.css";\nfunction Add() {\n  let n = $state(0);\n  return <button onClick={() => (n += 1)}>{n}</button>;\n}\nexport default () => <Add />;\n',
  });
  const project = await openDev(root);
  try {
    const waits = async (): Promise<boolean> => (await (await fetch(project.url)).text()).includes("document.currentScript.remove()");
    assert.equal(await waits(), true);
    await project.after(() => project.edit("stato.config.ts", "{ site", '{ entry: "file", site'));
    assert.equal(await waits(), false);
    await project.after(() => project.edit("stato.config.ts", 'entry: "file"', 'scripts: "inline"'));
    assert.equal(await waits(), true);
  } finally {
    await project.close();
    removeSite("dev-styles-first");
  }
});

test("dev sends the site's policy with inline code allowed, answers an old path", async () => {
  const root = writeSite("dev-hosting", {
    ...devFiles,
    "src/pages/index.tsx": "export default function Index() {\n  return <h1>Home</h1>;\n}\n",
    "stato.config.ts": 'export default { site: "https://example.com", base: "/docs/", csp: { "img-src": "\'self\' https://img.example.com" }, redirects: { "/old/": "/", "/away": "https://other.example/", "/jp": "/日本/" } };\n',
  });
  const project = await openDev(root, {}, "/docs/");
  try {
    const ask = (path: string): Promise<Response> => fetch(new URL(path, project.url), { redirect: "manual" });
    const policy = (await ask("/docs/")).headers.get("content-security-policy") ?? "";
    assert.match(policy, /img-src 'self' https:\/\/img\.example\.com/);
    assert.match(policy, /script-src 'self' 'unsafe-inline';/);
    const home = await (await ask("/docs/")).text();
    assert.match(home, /<h1>Home<\/h1>/);
    assert.doesNotMatch(home, /speculationrules|http-equiv/);
    await project.after(() => project.edit("stato.config.ts", '"/old/": "/"', '"/": "/away"'));
    assert.match(project.log.at(-1) ?? "", /"redirects" has the old path "\/", which is the path of .*src\/pages\/index\.tsx/);
    assert.equal((await ask("/docs/")).status, 200);
    await project.after(() => project.edit("stato.config.ts", '"/": "/away"', '"/old/": "/"'));
    assert.match((await ask("/docs/?nojs")).headers.get("content-security-policy") ?? "", /^sandbox/);
    for (const [path, to] of [["/docs/old/", "/docs/"], ["/docs/old", "/docs/"], ["/docs/old/index.html", "/docs/"], ["/docs/away", "https://other.example/"], ["/docs/jp", "/docs/%E6%97%A5%E6%9C%AC/"]] as const) {
      const answer = await ask(path);
      assert.equal(answer.status, 302, path);
      assert.equal(answer.headers.get("location"), to, path);
    }
  } finally {
    await project.close();
    removeSite("dev-hosting");
  }
});
