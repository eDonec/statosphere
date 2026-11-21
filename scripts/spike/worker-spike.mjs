import { mkdirSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { basename, join } from "node:path";
import { pathToFileURL, fileURLToPath } from "node:url";
import { Worker } from "node:worker_threads";
import * as esbuild from "esbuild";
import { generate, serverComponent, siteDir, COMPONENTS } from "./gen-site.mjs";

const EDITS = Number(process.argv[2] ?? 50);
const workerFile = fileURLToPath(new URL("./worker-spike-worker.mjs", import.meta.url));
const cacheDir = join(siteDir, "node_modules", ".cache", "statosphere");

function stats(values) {
  const sorted = [...values].sort((a, b) => a - b);
  const at = (q) => sorted[Math.min(sorted.length - 1, Math.floor(q * sorted.length))];
  return { p50: +at(0.5).toFixed(1), p95: +at(0.95).toFixed(1), max: +sorted.at(-1).toFixed(1) };
}

function ask(worker, message) {
  return new Promise((resolve, reject) => {
    worker.removeAllListeners("error");
    worker.once("message", resolve);
    worker.once("error", reject);
    worker.postMessage(message);
  });
}

async function run(mode) {
  generate();
  rmSync(cacheDir, { recursive: true, force: true });
  const serverDir = join(siteDir, "src/server");
  const ctx = await esbuild.context(mode === "modules" ? {
    entryPoints: readdirSync(serverDir).map((name) => join(serverDir, name)),
    bundle: true, splitting: true, format: "esm", platform: "node", write: false, metafile: true,
    outdir: cacheDir, entryNames: "[name]-[hash]", chunkNames: "chunk-[hash]", outExtension: { ".js": ".mjs" },
  } : {
    entryPoints: [join(serverDir, "entry.ts")],
    bundle: true, format: "esm", platform: "node", write: false, outfile: "entry.mjs", metafile: true,
  });
  const written = new Set();
  const filesPerEdit = [];
  let pathsRuns = 0;
  let worker = mode === "fresh" ? null : new Worker(workerFile);
  const rows = { rebuild: [], write: [], load: [], paths: [], render: [], total: [] };
  const heap = {};
  let instanceofOk = true;
  let bundleBytes = 0;

  for (let version = 0; version <= EDITS; version++) {
    const target = (version * 37) % COMPONENTS;
    const t0 = performance.now();
    if (version > 0) writeFileSync(join(siteDir, `src/server/c${target}.ts`), serverComponent(target, ` v${version}`));
    const result = await ctx.rebuild();
    const code = result.outputFiles[0].text;
    bundleBytes = result.outputFiles.reduce((sum, file) => sum + file.text.length, 0);
    const t1 = performance.now();

    let message;
    if (mode === "hook") {
      message = { kind: "hook", version, code, keepPaths: true };
    } else if (mode === "modules") {
      mkdirSync(cacheDir, { recursive: true });
      let fresh = 0;
      let entry;
      for (const file of result.outputFiles) {
        if (basename(file.path).startsWith("entry-")) entry = file.path;
        if (written.has(file.path)) continue;
        writeFileSync(file.path, file.contents);
        written.add(file.path);
        fresh++;
      }
      if (version > 0) filesPerEdit.push(fresh);
      message = { kind: "file", version, url: pathToFileURL(entry).href };
    } else {
      const dir = join(cacheDir, `v${version}`);
      mkdirSync(dir, { recursive: true });
      const file = join(dir, "entry.mjs");
      writeFileSync(file, code);
      if (version > 2) rmSync(join(cacheDir, `v${version - 3}`), { recursive: true, force: true });
      message = { kind: "file", version, url: pathToFileURL(file).href, keepPaths: mode === "cache" };
    }
    const t2 = performance.now();
    if (mode === "fresh") {
      if (worker) await worker.terminate();
      worker = new Worker(workerFile);
    }
    const reply = await ask(worker, message);
    const t3 = performance.now();

    if (!reply.instanceofOk) instanceofOk = false;
    if (version > 0 && reply.pathsRan) pathsRuns++;
    if (version === 1 || version === Math.floor(EDITS / 2) || version === EDITS) {
      heap[`v${version}`] = (await ask(worker, { kind: "heap" })).heapMb;
    }
    if (version === 0) continue;
    rows.rebuild.push(t1 - t0);
    rows.write.push(t2 - t1);
    rows.load.push(reply.loadMs);
    rows.paths.push(reply.pathsMs);
    rows.render.push(reply.renderMs);
    rows.total.push(t3 - t0);
  }
  await worker.terminate();
  await ctx.dispose();
  return {
    mode, edits: EDITS, bundleKb: Math.round(bundleBytes / 1024),
    rebuild: stats(rows.rebuild), write: stats(rows.write), load: stats(rows.load),
    paths: stats(rows.paths), render: stats(rows.render), total: stats(rows.total),
    heapMb: heap, propsSurviveInstanceof: instanceofOk, pathsRuns,
    filesWrittenPerEdit: filesPerEdit.length ? stats(filesPerEdit) : undefined, outputFiles: written.size || undefined,
  };
}

const results = [];
for (const mode of (process.env.SPIKE_MODES ?? "hook,cache,fresh,modules").split(",")) results.push(await run(mode));
console.log(`node ${process.version} ${process.platform} weight=${process.env.SPIKE_WEIGHT ?? 50} edits=${EDITS}`);
for (const r of results) console.log(JSON.stringify(r));
