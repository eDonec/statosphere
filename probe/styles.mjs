import { createServer } from "node:http";
import * as playwright from "playwright";

const [engine = "webkit", count = "1200", delays = "0"] = process.argv.slice(2);
const css = `${Array.from({ length: 3000 }, (_, i) => `.c${i}{margin:${i}px}`).join("")}.flex{display:flex}`;
const link = '<link rel="stylesheet" href="/s.css?D">';
const preload = '<link rel="modulepreload" href="/a.js">';
const entry = '<script type="module">import a from"/a.js";a()</script>';
const waits = `<script type="module">import a from"/a.js";const p=[...document.querySelectorAll('link[rel="stylesheet"]')].filter(l=>!l.sheet);if(p[0]&&document.readyState!="complete"){window.waited=1;await Promise.race([Promise.all(p.map(l=>new Promise(r=>l.onload=l.onerror=r))),new Promise(r=>onload=r)])}a()</script>`;
const doc = (head, tail = "") => `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>x</title>${head}</head><body><div id="b" class="flex">text</div>${"<p>row</p>".repeat(50)}${tail}</body></html>`;
const pages = {
  plain: doc(link + preload + entry),
  "no preload": doc(link + entry),
  "blocking=render": doc(link.replace("href", 'blocking="render" href') + preload + entry),
  "module at the end": doc(link + preload, entry),
  "inline script at the end": doc(link + preload + entry, "<script>document.currentScript.remove()</script>"),
  "inline script after the link": doc(`${link}<script>document.currentScript.remove()</script>${preload}${entry}`),
  "entry waits for load": doc(link + preload + waits),
};
const server = createServer((request, response) => {
  const url = new URL(request.url, "http://x");
  const send = (type, body, cache = "public, max-age=31536000, immutable", code = 200) => {
    response.writeHead(code, { "content-type": type, "cache-control": cache });
    response.end(body);
  };
  if (url.pathname === "/a.js") return send("text/javascript", 'export default()=>{const l=document.querySelector("link");window.got=[getComputedStyle(document.getElementById("b")).display,!!l.sheet,document.readyState,performance.now()]}');
  if (url.pathname === "/s.css") {
    const mode = url.searchParams.get("d");
    if (mode === "hang") return;
    if (mode === "404") return setTimeout(() => send("text/css", "", "no-store", 404), 300);
    return setTimeout(() => send("text/css", css), Number(mode));
  }
  const name = url.searchParams.get("p");
  if (!pages[name]) return send("text/plain", "", "no-store", 404);
  const tag = url.searchParams.get("cold");
  send("text/html", pages[name].replace("?D", `?d=${url.searchParams.get("d")}${tag ? `&n=${tag}` : ""}`), "no-store");
});
await new Promise((done) => server.listen(0, done));
const base = `http://localhost:${server.address().port}/`;
const browser = await playwright[engine].launch();
const median = (all) => all.sort((a, b) => a - b)[all.length >> 1]?.toFixed(0);
let serial = 0;
for (const delay of delays.split(","))
  for (const cached of delay === "hang" ? [false] : [true, false])
    for (const name of Object.keys(pages)) {
      const total = delay === "0" ? Number(count) : delay === "hang" ? 4 : 40;
      const out = {};
      const times = [];
      let waited = 0;
      await Promise.all(Array.from({ length: 4 }, async () => {
        const page = await (await browser.newContext()).newPage();
        for (let i = 0; i < total / 4; i += 1) {
          serial += 1;
          await page.goto(`${base}?p=${encodeURIComponent(name)}&d=${delay}${cached ? "" : `&cold=${serial}`}`, { waitUntil: "commit" });
          const got = await page.waitForFunction(() => window.got, undefined, { timeout: delay === "hang" ? 4000 : 15000, polling: 20 }).then((h) => h.jsonValue(), () => ["never", "", "", 0]);
          const key = got.slice(0, 3).join(" ");
          out[key] = (out[key] ?? 0) + 1;
          times.push(got[3]);
          if (await page.evaluate(() => window.waited).catch(() => 0)) waited += 1;
        }
        await page.context().close();
      }));
      console.log([engine, `css ${delay}`, cached ? "cached" : "cold", name, JSON.stringify(out), `waited ${waited}`, `ran at ${median(times)} ms`].join(" | "));
    }
await browser.close();
server.closeAllConnections();
server.close();
