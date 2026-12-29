import { createServer } from "node:http";
import { readFileSync } from "node:fs";
import { extname, join } from "node:path";
import * as playwright from "playwright";
import { build } from "../dist/build/index.js";
import { removeSite, writeSite } from "../test/helpers/site.ts";
import { devFiles } from "../test/helpers/dev-site.ts";

const [engine = "webkit", loads = "7200"] = process.argv.slice(2);
const wait = "<script>document.currentScript.remove()</script>";
const root = writeSite("probe-real", {
  ...devFiles,
  "src/box.css": `${Array.from({ length: 3000 }, (_, i) => `.c${i}{margin:${i}px}`).join("\n")}\n.box { display: flex; }`,
  "src/pages/box.tsx": `import "../box.css";
function Box() {
  const root = $ref<HTMLDivElement>();
  $effect(() => {
    root.dataset.display = getComputedStyle(root).display;
  });
  return <div id="box" ref={root} class="box">box</div>;
}
export default () => <main><Box /></main>;
`,
});
const result = await build({ root });
if (!result.ok) throw new Error(JSON.stringify(result.diagnostics));
const types = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css" };
const server = createServer((request, response) => {
  const url = new URL(request.url, "http://x");
  const file = url.pathname.endsWith("/") ? `${url.pathname}index.html` : url.pathname;
  try {
    let body = readFileSync(join(root, "dist", file), "utf8");
    if (file.endsWith(".html")) {
      if (!body.includes(wait)) throw new Error("the page has no wait");
      if (url.searchParams.has("without")) body = body.replace(wait, "");
      const tag = url.searchParams.get("cold");
      if (tag) body = body.replace('.css"', `.css?${tag}"`);
    }
    response.writeHead(200, { "content-type": types[extname(file)] ?? "text/plain", "cache-control": file.endsWith(".html") ? "no-store" : "public, max-age=31536000, immutable" });
    response.end(body);
  } catch {
    response.writeHead(404);
    response.end();
  }
});
await new Promise((done) => server.listen(0, done));
const browser = await playwright[engine].launch();
let serial = 0;
for (const variant of ["cold", "cold without", "cached", "cached without"]) {
  const count = {};
  await Promise.all(Array.from({ length: 4 }, async () => {
    const page = await (await browser.newContext()).newPage();
    for (let i = 0; i < Number(loads) / 4; i += 1) {
      serial += 1;
      await page.goto(`http://localhost:${server.address().port}/box/?${variant.startsWith("cold") ? `cold=${serial}&` : ""}${variant.endsWith("without") ? "without" : ""}`);
      const got = await page.waitForFunction(() => document.getElementById("box")?.dataset.display, undefined, { timeout: 10000 }).then((h) => h.jsonValue(), () => "never");
      count[got] = (count[got] ?? 0) + 1;
    }
    await page.context().close();
  }));
  console.log(engine, variant, JSON.stringify(count));
}
await browser.close();
server.closeAllConnections();
server.close();
removeSite("probe-real");
