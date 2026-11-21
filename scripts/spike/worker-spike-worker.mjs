import { registerHooks } from "node:module";
import { parentPort } from "node:worker_threads";

const sources = new Map();
registerHooks({
  resolve(specifier, context, next) {
    if (specifier.startsWith("stato-bundle://")) return { url: specifier, format: "module", shortCircuit: true };
    return next(specifier, context);
  },
  load(url, context, next) {
    if (url.startsWith("stato-bundle://")) return { format: "module", source: sources.get(url), shortCircuit: true };
    return next(url, context);
  },
});

let stored = null;

parentPort.on("message", async (message) => {
  if (message.kind === "heap") {
    if (globalThis.gc) globalThis.gc();
    parentPort.postMessage({ heapMb: Math.round(process.memoryUsage().heapUsed / 1048576) });
    return;
  }
  const t0 = performance.now();
  let url = message.url;
  if (message.kind === "hook") {
    url = `stato-bundle://v${message.version}/entry.mjs`;
    sources.set(url, message.code);
  }
  const bundle = await import(url);
  const t1 = performance.now();

  let pathsMs = 0;
  let pathsRan = false;
  if (!stored || (!message.keepPaths && stored.module !== bundle.blog)) {
    const p0 = performance.now();
    stored = { module: bundle.blog, list: bundle.blog.paths() };
    pathsMs = performance.now() - p0;
    pathsRan = true;
  }
  const t2 = performance.now();
  const html = bundle.blog.render(stored.list[7].props);
  const page = bundle.staticPages[3].render({ title: "t", items: ["a", "bb", "ccc"] });
  const t3 = performance.now();

  parentPort.postMessage({
    loadMs: t1 - t0,
    pathsMs,
    pathsRan,
    renderMs: t3 - t2,
    instanceofOk: html.includes("<!--post-->"),
    bytes: html.length + page.length,
  });
});
