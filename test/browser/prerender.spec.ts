import { spawn } from "node:child_process";
import { mkdtempSync, readFileSync } from "node:fs";
import { rm } from "node:fs/promises";
import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { extname, join } from "node:path";
import { chromium, expect, test } from "@playwright/test";
import { build } from "../../src/build/index.ts";
import { devFiles } from "../helpers/dev-site.ts";
import { removeSite, writeSite } from "../helpers/site.ts";

const files = {
  ...devFiles,
  "stato.config.ts": 'export default { site: "https://example.com", speculation: { mode: "prerender", except: ["/left/"] } };\n',
  "src/lib/stores.ts": `export const cart = $store({ n: 0 }, { persist: "local", key: "cart" });
export const visit = $store({ n: 0, look: "light" }, { persist: "session", key: "visit", reflect: { look: "data-look" } });
`,
  "src/lib/theme.ts": 'export const theme = $store({ mode: "light", wide: true }, { persist: "local", key: "theme", reflect: { mode: "data-theme", wide: "data-wide" } });\n',
  "src/components/theme.tsx": 'import { theme } from "../lib/theme";\nexport function Theme() { return <button type="button" onClick={() => (theme.mode = "blue")}>{theme.mode}</button>; }\n',
  "src/components/hover.tsx": `import { cart, visit } from "../lib/stores";
import { theme } from "../lib/theme";
function change() {
  cart.n = 5;
  visit.n = 7;
  visit.look = "dark";
  theme.mode = "dark";
  theme.wide = false;
}
export function Hover() {
  const go = (link: HTMLElement) => setTimeout(() => { change(); setTimeout(() => link.click(), 200); }, 1500);
  return <nav onMouseOver={(event) => { if (event.target instanceof HTMLAnchorElement) go(event.target); }}>
    <a class="go" href="/next/">next</a><a class="go" href="/next/?follow" rel="nofollow">nofollow</a><a class="go" href="/left/">left</a>
  </nav>;
}
`,
  "src/components/told.tsx": `import { cart, visit } from "../lib/stores";
export function Told() {
  $client(() => {
    const tell = () => setTimeout(() => {
      const { look, theme, wide } = document.documentElement.dataset;
      const [entry] = performance.getEntriesByType("navigation") as (PerformanceEntry & { activationStart: number })[];
      void fetch("/told", { method: "POST", body: JSON.stringify({ drawnAhead: (entry?.activationStart ?? 0) > 0, text: document.getElementById("told")?.textContent, look, theme, wide }) });
    }, 100);
    if ((document as { prerendering?: boolean }).prerendering) document.addEventListener("prerenderingchange", tell);
    else tell();
  });
  return <p id="told">{cart.n + " " + visit.n}</p>;
}
`,
  "src/pages/index.tsx": 'import "../site.css";\nimport { Hover } from "../components/hover";\nexport default () => <Hover />;\n',
  "src/site.css": "body { margin: 0; } .go { display: block; height: 100px; }",
  "src/pages/next.tsx": 'import { Theme } from "../components/theme";\nimport { Told } from "../components/told";\nexport default () => <main><Told /><Theme load={{ media: "(max-width: 1px)" }} /></main>;\n',
  "src/pages/left.tsx": 'import { Told } from "../components/told";\nexport default () => <main><Told /></main>;\n',
};

const types: Readonly<Record<string, string>> = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css" };
const site = "prerender";
let server: Server | undefined;
let origin = "";
let told: (body: string) => void = () => {};

test.skip(({ browserName }) => browserName !== "chromium", "only Chromium draws a page ahead");
test.describe.configure({ mode: "serial", timeout: 90_000 });

test.beforeAll(async () => {
  const root = writeSite(site, files);
  expect((await build({ root })).diagnostics).toEqual([]);
  server = createServer(async (request, response) => {
    const { pathname } = new URL(request.url ?? "/", "http://localhost");
    if (pathname === "/told") {
      let body = "";
      for await (const part of request) body += part;
      response.end();
      told(body);
      return;
    }
    const file = pathname.endsWith("/") ? `${pathname}index.html` : pathname;
    try {
      const body = readFileSync(join(root, "dist", file));
      response.writeHead(200, { "content-type": types[extname(file)] ?? "text/plain" });
      response.end(body);
    } catch {
      response.writeHead(404);
      response.end();
    }
  });
  await new Promise<void>((done) => server?.listen(0, "localhost", done));
  origin = `http://localhost:${(server.address() as AddressInfo).port}`;
});
test.afterAll(() => {
  server?.closeAllConnections();
  server?.close();
  removeSite(site);
});

interface Reply {
  id?: number;
  result?: { result?: { value?: unknown } };
}

// Chromium draws no page ahead while DevTools is attached, as Playwright always is, so only the mouse is moved that way.
async function openByHover(link: number): Promise<Record<string, unknown>> {
  const profile = mkdtempSync(join(tmpdir(), "stato-prerender-"));
  const flags = ["--headless=new", "--no-sandbox", "--no-first-run", "--window-size=1000,800", "--remote-debugging-port=0"];
  const browser = spawn(chromium.executablePath(), [...flags, `--user-data-dir=${profile}`, `${origin}/`], { stdio: "ignore" });
  const gone = new Promise((done) => browser.once("exit", done));
  const answer = new Promise<string>((done) => {
    told = done;
  });
  try {
    let address = "";
    await expect(async () => {
      const [port] = readFileSync(join(profile, "DevToolsActivePort"), "utf8").split("\n");
      const pages = (await (await fetch(`http://127.0.0.1:${port}/json/list`)).json()) as { url: string; webSocketDebuggerUrl: string }[];
      address = pages.find(({ url }) => url === `${origin}/`)?.webSocketDebuggerUrl ?? "";
      expect(address).not.toBe("");
    }).toPass();
    const socket = new WebSocket(address);
    await new Promise((done) => socket.addEventListener("open", done, { once: true }));
    let last = 0;
    const send = (method: string, params: object): Promise<Reply> => {
      last += 1;
      const id = last;
      return new Promise((done) => {
        socket.addEventListener("message", (event) => {
          const reply = JSON.parse(String(event.data)) as Reply;
          if (reply.id === id) done(reply);
        });
        socket.send(JSON.stringify({ id, method, params }));
      });
    };
    await expect(async () => {
      const ready = await send("Runtime.evaluate", { expression: "document.querySelector('nav').dataset.enhanced ?? 'no'" });
      expect(ready.result?.result?.value).toBe("");
    }).toPass();
    await send("Input.dispatchMouseEvent", { type: "mouseMoved", x: 100, y: 50 + link * 100 });
    socket.close();
    return JSON.parse(await answer) as Record<string, unknown>;
  } finally {
    browser.kill();
    await gone;
    await rm(profile, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
  }
}

const latest = { text: "5 7", look: "dark" };

test("a page drawn while the mouse rests on its link shows what the stores hold when it is opened", async () => {
  expect(await openByHover(0)).toEqual({ drawnAhead: true, ...latest, theme: "dark" });
});

test("a link with `nofollow` is opened as before", async () => {
  expect(await openByHover(1)).toEqual({ drawnAhead: false, ...latest, theme: "dark" });
});

test("a link to a path of `except` is opened as before", async () => {
  expect(await openByHover(2)).toEqual({ drawnAhead: false, ...latest });
});
