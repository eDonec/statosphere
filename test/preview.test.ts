import assert from "node:assert/strict";
import { symlinkSync } from "node:fs";
import { type IncomingHttpHeaders, request } from "node:http";
import { networkInterfaces } from "node:os";
import { join } from "node:path";
import { after, before, describe, test } from "node:test";
import { gunzipSync } from "node:zlib";
import { build } from "../src/build/index.ts";
import "../src/cli/commands/preview.ts";
import { main } from "../src/cli/main.ts";
import { type StaticServer, startStaticServer } from "../src/dev/static.ts";
import { removeSite, writeSite } from "./helpers/site.ts";

interface Reply {
  status: number;
  headers: IncomingHttpHeaders;
  body: Buffer;
}

interface Ask {
  method?: string;
  headers?: Record<string, string>;
}

function ask(server: Pick<StaticServer, "url">, path: string, options: Ask = {}): Promise<Reply> {
  const { hostname, port } = new URL(server.url);
  return new Promise((resolve, reject) => {
    const req = request(
      { hostname: hostname.replace(/^\[(.*)\]$/, "$1"), port, path, method: options.method ?? "GET", headers: options.headers, agent: false },
      (res) => {
        const chunks: Buffer[] = [];
        res.on("data", (chunk: Buffer) => chunks.push(chunk));
        res.on("end", () => resolve({ status: res.statusCode ?? 0, headers: res.headers, body: Buffer.concat(chunks) }));
        res.on("error", reject);
      },
    );
    req.on("error", reject);
    req.end();
  });
}

const files: Record<string, string> = {
  "out/index.html": "<h1>Home</h1>",
  "out/blog/index.html": "<h1>Blog</h1>",
  "out/404.html": "<h1>Missing</h1>",
  "out/style.css": "body { color: red; }",
  "out/app.js": "export const x = 1;",
  "out/logo.svg": "<svg></svg>",
  "out/data.json": '{"a":1}',
  "out/feed.xml": "<feed/>",
  "out/notes.txt": "notes",
  "out/blob.xyz": "blob",
  "out/café menu.txt": "menu",
  "secret.txt": "secret",
};

let site = "";
const servers: Record<"zero" | "one" | "two" | "hosted" | "open", StaticServer | undefined> = {
  zero: undefined,
  one: undefined,
  two: undefined,
  hosted: undefined,
  open: undefined,
};

function at(name: keyof typeof servers): StaticServer {
  const server = servers[name];
  assert.ok(server);
  return server;
}

before(async () => {
  site = writeSite("preview", files);
  symlinkSync(site, join(site, "out", "link"), "junction");
  const root = join(site, "out");
  servers.zero = await startStaticServer({ root, level: 0, port: 0 });
  servers.one = await startStaticServer({ root, level: 1, port: 0 });
  servers.two = await startStaticServer({ root, level: 2, port: 0 });
  servers.hosted = await startStaticServer({ root, level: 1, port: 0, host: "127.0.0.1" });
  servers.open = await startStaticServer({ root, level: 1, port: 0 });
});

after(async () => {
  for (const server of Object.values(servers)) await server?.close();
  removeSite("preview");
});

test("without --host the server binds to localhost", () => {
  const server = at("one");
  assert.equal(server.url, `http://localhost:${server.port}/`);
  assert.notEqual(server.port, 0);
});

const hasIpv6Loopback = Object.values(networkInterfaces()).some((list) =>
  (list ?? []).some((address) => address.address === "::1"),
);

test("on localhost the server answers on both 127.0.0.1 and ::1", { skip: !hasIpv6Loopback && "no IPv6 loopback" }, async () => {
  const server = at("one");
  for (const hostname of ["127.0.0.1", "[::1]"]) {
    assert.equal((await ask({ url: `http://${hostname}:${server.port}/` }, "/")).status, 200, hostname);
  }
});

test("with --host localhost, a Host header naming any loopback address is served and another host is refused", async () => {
  const server = await startStaticServer({ root: join(site, "out"), level: 1, port: 0, host: "localhost" });
  try {
    for (const host of [`localhost:${server.port}`, `127.0.0.1:${server.port}`, `[::1]:${server.port}`, "LOCALHOST"]) {
      assert.equal((await ask({ url: `http://127.0.0.1:${server.port}/` }, "/", { headers: { host } })).status, 200, host);
    }
    for (const host of ["evil.example", `localhost:${server.port + 1}`, `localhost:`]) {
      assert.equal((await ask({ url: `http://127.0.0.1:${server.port}/` }, "/", { headers: { host } })).status, 403, host);
    }
  } finally {
    await server.close();
  }
});

test("with --host 0.0.0.0, a Host header naming localhost or an address of this machine is served and any other name is refused", async () => {
  const server = await startStaticServer({ root: join(site, "out"), level: 1, port: 0, host: "0.0.0.0" });
  const own = Object.values(networkInterfaces())
    .flatMap((list) => list ?? [])
    .map((address) => (address.family === "IPv6" ? `[${address.address}]` : address.address));
  try {
    assert.equal(server.url, `http://localhost:${server.port}/`);
    for (const name of ["localhost", "127.0.0.1", ...own]) {
      const host = `${name}:${server.port}`;
      assert.equal((await ask({ url: `http://127.0.0.1:${server.port}/` }, "/", { headers: { host } })).status, 200, host);
    }
    for (const host of ["evil.example", `evil.example:${server.port}`, `0.0.0.0:${server.port}`, `192.0.2.1:${server.port}`]) {
      assert.equal((await ask({ url: `http://127.0.0.1:${server.port}/` }, "/", { headers: { host } })).status, 403, host);
    }
  } finally {
    await server.close();
  }
});

test("level 0 serves a file for its exact path only", async () => {
  const css = await ask(at("zero"), "/style.css");
  assert.equal(css.status, 200);
  assert.equal(css.body.toString(), "body { color: red; }");
  assert.equal(css.headers["content-length"], String(css.body.length));
  for (const path of ["/", "/blog/", "/nope", "/blog"]) {
    const reply = await ask(at("zero"), path);
    assert.equal(reply.status, 404, path);
    assert.equal(reply.body.toString(), "Not found", path);
    assert.equal(reply.headers["content-type"], "text/plain; charset=utf-8", path);
  }
});

test("level 1 also serves index.html for a folder path", async () => {
  const home = await ask(at("one"), "/");
  assert.equal(home.status, 200);
  assert.equal(home.body.toString(), "<h1>Home</h1>");
  assert.equal(home.headers["content-type"], "text/html; charset=utf-8");
  const blog = await ask(at("one"), "/blog/");
  assert.equal(blog.status, 200);
  assert.equal(blog.body.toString(), "<h1>Blog</h1>");
  assert.equal((await ask(at("one"), "/blog/index.html")).status, 200);
  assert.equal((await ask(at("one"), "/blog")).status, 404);
  assert.equal((await ask(at("one"), "/style.css/")).status, 404);
});

test("below level 2 a missing path is a plain Not found, even with a 404.html", async () => {
  const reply = await ask(at("one"), "/nope/", { headers: { "accept-encoding": "gzip" } });
  assert.equal(reply.status, 404);
  assert.equal(reply.body.toString(), "Not found");
  assert.equal(reply.headers["content-encoding"], undefined);
});

test("level 2 answers a missing path with the content of 404.html", async () => {
  for (const path of ["/nope", "/blog/missing/"]) {
    const reply = await ask(at("two"), path);
    assert.equal(reply.status, 404, path);
    assert.equal(reply.body.toString(), "<h1>Missing</h1>", path);
    assert.equal(reply.headers["content-type"], "text/html; charset=utf-8", path);
  }
});

test("level 2 sends a folder path without its slash to the folder, with its query", async () => {
  const reply = await ask(at("two"), "/blog?page=2");
  assert.equal(reply.status, 301);
  assert.equal(reply.headers.location, "/blog/?page=2");
  assert.equal((await ask(at("two"), "//evil.example/%2e%2e")).headers.location, undefined);
});

test("the MIME type comes from the extension, with application/octet-stream for the rest", async () => {
  const expected: [string, string][] = [
    ["/index.html", "text/html; charset=utf-8"],
    ["/style.css", "text/css; charset=utf-8"],
    ["/app.js", "text/javascript; charset=utf-8"],
    ["/logo.svg", "image/svg+xml"],
    ["/data.json", "application/json"],
    ["/feed.xml", "application/xml"],
    ["/notes.txt", "text/plain; charset=utf-8"],
    ["/blob.xyz", "application/octet-stream"],
  ];
  for (const [path, type] of expected) {
    const reply = await ask(at("zero"), path);
    assert.equal(reply.status, 200, path);
    assert.equal(reply.headers["content-type"], type, path);
  }
});

test("the request path is percent-decoded before lookup, and the query is ignored", async () => {
  const reply = await ask(at("zero"), "/caf%C3%A9%20menu.txt");
  assert.equal(reply.status, 200);
  assert.equal(reply.body.toString(), "menu");
  assert.equal((await ask(at("zero"), "/style.css?v=1")).status, 200);
  assert.equal((await ask(at("zero"), "/%E0%A4%A")).status, 404);
});

test("level 2 compresses text types with gzip when the request accepts it", async () => {
  for (const path of ["/", "/style.css", "/app.js", "/logo.svg", "/data.json", "/feed.xml", "/notes.txt"]) {
    const plain = await ask(at("two"), path);
    const zipped = await ask(at("two"), path, { headers: { "accept-encoding": "deflate, gzip;q=0.8" } });
    assert.equal(zipped.status, 200, path);
    assert.equal(zipped.headers["content-encoding"], "gzip", path);
    assert.equal(zipped.headers.vary, "Accept-Encoding", path);
    assert.equal(zipped.headers["content-length"], String(zipped.body.length), path);
    assert.deepEqual(gunzipSync(zipped.body), plain.body, path);
    assert.equal(plain.headers["content-encoding"], undefined, path);
  }
  const missing = await ask(at("two"), "/nope", { headers: { "accept-encoding": "gzip" } });
  assert.equal(missing.status, 404);
  assert.equal(gunzipSync(missing.body).toString(), "<h1>Missing</h1>");
});

test("level 2 does not compress when gzip is refused or the type is not text", async () => {
  const refused = await ask(at("two"), "/style.css", { headers: { "accept-encoding": "gzip;q=0, br" } });
  assert.equal(refused.headers["content-encoding"], undefined);
  assert.equal(refused.body.toString(), "body { color: red; }");
  const binary = await ask(at("two"), "/blob.xyz", { headers: { "accept-encoding": "gzip" } });
  assert.equal(binary.headers["content-encoding"], undefined);
  assert.equal(binary.body.toString(), "blob");
});

test("level 1 never compresses", async () => {
  const reply = await ask(at("one"), "/style.css", { headers: { "accept-encoding": "gzip" } });
  assert.equal(reply.headers["content-encoding"], undefined);
  assert.equal(reply.body.toString(), "body { color: red; }");
});

test("HEAD answers with the headers of GET and no body", async () => {
  const head = await ask(at("two"), "/style.css", { method: "HEAD", headers: { "accept-encoding": "gzip" } });
  const get = await ask(at("two"), "/style.css", { headers: { "accept-encoding": "gzip" } });
  assert.equal(head.status, 200);
  assert.equal(head.body.length, 0);
  assert.equal(head.headers["content-length"], get.headers["content-length"]);
  assert.equal(head.headers["content-type"], get.headers["content-type"]);
  const missing = await ask(at("one"), "/nope", { method: "HEAD" });
  assert.equal(missing.status, 404);
  assert.equal(missing.body.length, 0);
});

test("methods other than GET and HEAD are refused with 405", async () => {
  const reply = await ask(at("one"), "/", { method: "POST" });
  assert.equal(reply.status, 405);
  assert.equal(reply.headers.allow, "GET, HEAD");
});

test("a path that resolves outside the folder is a 404", async () => {
  const secret = join(site, "secret.txt");
  const attempts = [
    "/../secret.txt",
    "/blog/../../secret.txt",
    "/%2e%2e/secret.txt",
    "/%2E%2E%2Fsecret.txt",
    "/..%5Csecret.txt",
    "/..\\secret.txt",
    `/${encodeURIComponent(secret)}`,
    "/link/secret.txt",
    "/%00",
  ];
  for (const name of ["zero", "two"] as const) {
    for (const path of attempts) {
      const reply = await ask(at(name), path);
      assert.equal(reply.status, 404, `${name} ${path}`);
      assert.doesNotMatch(reply.body.toString(), /secret/, `${name} ${path}`);
    }
  }
});

test("with --host, a request whose Host header names another host is refused with 403", async () => {
  const server = at("hosted");
  assert.equal(server.url, `http://127.0.0.1:${server.port}/`);
  for (const host of [`127.0.0.1:${server.port}`, "127.0.0.1"]) {
    assert.equal((await ask(server, "/", { headers: { host } })).status, 200, host);
  }
  for (const host of ["evil.example", `evil.example:${server.port}`, `localhost:${server.port}`, `127.0.0.1:1`]) {
    const reply = await ask(server, "/", { headers: { host } });
    assert.equal(reply.status, 403, host);
    assert.doesNotMatch(reply.body.toString(), /Home/, host);
  }
});

test("without --host, the Host header is not checked", async () => {
  assert.equal((await ask(at("open"), "/", { headers: { host: "evil.example" } })).status, 200);
});

function capture(): { lines: string[]; io: { out: (line: string) => void; err: (line: string) => void } } {
  const lines: string[] = [];
  return { lines, io: { out: (line) => lines.push(line), err: (line) => lines.push(line) } };
}

async function waitFor(check: () => boolean): Promise<void> {
  for (let i = 0; i < 200 && !check(); i += 1) await new Promise((resolve) => setTimeout(resolve, 25));
  assert.ok(check());
}

test("stato preview serves outDir from the config until interrupted", async () => {
  const root = writeSite("preview-cli", {
    "stato.config.ts": 'export default { site: "https://example.com", outDir: "out" };\n',
    "out/index.html": "<h1>Built</h1>",
  });
  const cwd = process.cwd();
  process.chdir(root);
  try {
    const { lines, io } = capture();
    const running = main(["preview", "--port", "0", "--level", "2"], io);
    try {
      await waitFor(() => lines.some((line) => /http:\/\/localhost:\d+\//.test(line)));
      const url = /http:\/\/localhost:\d+\//.exec(lines.join("\n"))?.[0] ?? "";
      const reply = await ask({ url }, "/");
      assert.equal(reply.body.toString(), "<h1>Built</h1>");
      assert.equal((await ask({ url }, "/nope")).status, 404);
    } finally {
      process.emit("SIGINT");
    }
    assert.equal(await running, 0);
  } finally {
    process.chdir(cwd);
    removeSite("preview-cli");
  }
});

test("stato preview --config takes the config file's folder as the project root, as stato build does", async () => {
  const root = writeSite("preview-config", {
    "site1/stato.config.ts": 'export default { site: "https://example.com", outDir: "out" };\n',
    "site1/out/index.html": "<h1>Site one</h1>",
  });
  const cwd = process.cwd();
  process.chdir(root);
  try {
    const { lines, io } = capture();
    const running = main(["preview", "--config", join("site1", "stato.config.ts"), "--port", "0"], io);
    try {
      await waitFor(() => lines.some((line) => /http:\/\/localhost:\d+\/|stato build/.test(line)));
      const url = /http:\/\/localhost:\d+\//.exec(lines.join("\n"))?.[0];
      assert.ok(url, lines.join("\n"));
      assert.equal((await ask({ url }, "/")).body.toString(), "<h1>Site one</h1>");
    } finally {
      process.emit("SIGINT");
    }
    assert.equal(await running, 0);
  } finally {
    process.chdir(cwd);
    removeSite("preview-config");
  }
});

test("stato preview without an output folder exits with code 1", async () => {
  const root = writeSite("preview-empty", {
    "stato.config.ts": 'export default { site: "https://example.com" };\n',
  });
  const cwd = process.cwd();
  process.chdir(root);
  try {
    const { lines, io } = capture();
    assert.equal(await main(["preview", "--port", "0"], io), 1);
    assert.match(lines.join("\n"), /stato build/);
  } finally {
    process.chdir(cwd);
    removeSite("preview-empty");
  }
});

describe("stato preview of a site with a base", () => {
  const page = `import "./index.css";
import { Counter } from "../counter.tsx";
export default () => <main><p>Home</p><Counter /></main>;
`;
  let root = "";

  before(async () => {
    root = writeSite("preview-base", {
      "package.json": '{ "type": "module" }',
      "tsconfig.json": '{ "compilerOptions": { "jsx": "preserve", "jsxImportSource": "statosphere", "types": ["statosphere"], "module": "esnext", "moduleResolution": "bundler", "allowImportingTsExtensions": true, "noEmit": true } }',
      "stato.config.ts": 'export default { site: "https://example.com", base: "/app/", redirects: { "/old/": "/blog/" } };\n',
      "src/counter.tsx": 'export function Counter() {\n  let n = $state(0);\n  return <button type="button" onClick={() => (n += 1)}>{n}</button>;\n}\n',
      "src/pages/_layout.tsx": 'export default ({ children }: { children: unknown }) => <html lang="en"><head><title>Site</title></head><body>{children}</body></html>;\n',
      "src/pages/index.css": "p { color: red; }\n",
      "src/pages/index.tsx": page,
      "src/pages/blog.tsx": "export default () => <p>Blog</p>;\n",
      "src/pages/404.tsx": "export default () => <p>Missing</p>;\n",
    });
    const result = await build({ root });
    assert.equal(result.ok, true, JSON.stringify(result.diagnostics));
  });
  after(() => removeSite("preview-base"));

  test("written without its last slash is the same address", async () => {
    const server = await startStaticServer({ root: join(root, "dist"), level: 2, port: 0, base: "/app", toBase: true });
    try {
      assert.equal((await ask(server, "/")).headers.location, "/app/");
      assert.equal((await ask(server, "/app/")).status, 200);
      assert.equal((await ask(server, "/app/blog")).headers.location, "/app/blog/");
      assert.equal((await ask(server, "/apple/")).status, 404);
    } finally {
      await server.close();
    }
  });

  for (const level of [0, 1, 2]) {
    test(`at host level ${level}`, async () => {
      const { lines, io } = capture();
      const running = main(["preview", "--config", join(root, "stato.config.ts"), "--port", "0", "--level", String(level)], io);
      try {
        await waitFor(() => lines.length > 0);
        const url = /http:\/\/localhost:\d+\/app\/(?= )/.exec(lines.join("\n"))?.[0];
        assert.ok(url, lines.join("\n"));
        const get = (path: string): Promise<Reply> => ask({ url }, path);
        for (const path of ["/", "/app", "/?a=1"]) {
          const { status, headers } = await get(path);
          assert.deepEqual([status, headers.location], [302, path.includes("?") ? "/app/?a=1" : "/app/"], path);
        }
        const home = await get("/app/index.html");
        assert.equal(home.status, 200);
        assert.equal((await get("/app/")).status, level === 0 ? 404 : 200);
        const files = [...home.body.toString().matchAll(/"(\/[^"]+\.(?:css|js))"/g)].map(([, path = ""]) => path);
        for (const type of ["css", "javascript"]) assert.ok(files.some((path) => path.endsWith(type === "css" ? ".css" : ".js")), `${type} in ${home.body}`);
        for (const path of files) {
          assert.match(path, /^\/app\//);
          assert.equal((await get(path)).status, 200, path);
          assert.equal((await get(path.slice("/app".length))).status, 404, path);
        }
        const missing = await get("/app/nope/");
        assert.deepEqual([missing.status, missing.body.includes("<p>Missing")], [404, level === 2]);
        const old = await get("/app/old/index.html");
        const moved = await get("/app/old/");
        if (level === 2) assert.deepEqual([moved.status, moved.headers.location], [301, "/app/blog/"]);
        else assert.match(old.body.toString(), /url=[^"]*\/app\/blog\//);
      } finally {
        process.emit("SIGINT");
      }
      assert.equal(await running, 0);
    });
  }
});
