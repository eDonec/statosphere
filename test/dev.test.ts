import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { request } from "node:http";
import { join, resolve } from "node:path";
import { after, before, describe, test } from "node:test";
import { build } from "../src/build/index.ts";
import { createModelCache } from "../src/compiler/analyse/cache.ts";
import { startApi } from "../src/compiler/ts/session.ts";
import { defaults } from "../src/config/defaults.ts";
import { type BuildState, classify } from "../src/dev/classify.ts";
import { findTarget, startDevServer } from "../src/dev/server.ts";
import { ignored } from "../src/dev/watch.ts";
import type { Route } from "../src/router/routes.ts";
import { type DevProject, openDev } from "./helpers/dev.ts";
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

test("the model cache drops a changed module and the live modules that reach it", () => {
  const cache = createModelCache();
  const add = (file: string, live: boolean, ...imports: string[]): void => cache.set(file, { live, imports });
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
    compilerOptions: { jsx: "preserve", jsxImportSource: "statosphere", types: ["statosphere"], module: "esnext", moduleResolution: "bundler", strict: true },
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
