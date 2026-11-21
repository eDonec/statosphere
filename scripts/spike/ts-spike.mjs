import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { execSync } from "node:child_process";
import { API } from "typescript/sync";
import * as ast from "typescript/ast";
import { authorComponent, generate, siteDir, COMPONENTS } from "./gen-site.mjs";

const EDITS = Number(process.argv[2] ?? 30);
const tsconfig = join(siteDir, "tsconfig.json");
const fileOf = (i) => join(siteDir, `src/author/components/c${i}.tsx`);

function stats(values) {
  const sorted = [...values].sort((a, b) => a - b);
  const at = (q) => sorted[Math.min(sorted.length - 1, Math.floor(q * sorted.length))];
  return { p50: +at(0.5).toFixed(1), p95: +at(0.95).toFixed(1), max: +sorted.at(-1).toFixed(1) };
}

function collect(sourceFile) {
  const nodes = [];
  const visit = (node) => {
    if (ast.isIdentifier(node) || ast.isJsxExpression(node) || ast.isPropertyAccessExpression(node)) nodes.push(node);
    node.forEachChild(visit);
  };
  visit(sourceFile);
  return nodes;
}

generate();
const report = {};

let t = performance.now();
const api = new API({ cwd: siteDir });
let snapshot = api.createSnapshot({ openProjects: [tsconfig] });
let project = snapshot.getConfiguredProject(tsconfig);
report.openProjectMs = +(performance.now() - t).toFixed(1);

t = performance.now();
const first = project.program.getSourceFile(fileOf(0));
const firstNodes = collect(first);
const firstTypes = project.checker.getTypeAtLocation(firstNodes);
report.firstFileMs = +(performance.now() - t).toFixed(1);
report.nodesPerFile = firstNodes.length;
report.sampleType = project.checker.typeToString(firstTypes[firstNodes.findIndex((n) => ast.isIdentifier(n) && n.text === "label")]);

t = performance.now();
const all = [];
for (let i = 0; i < COMPONENTS; i++) {
  const sf = project.program.getSourceFile(fileOf(i));
  all.push(project.checker.getTypeAtLocation(collect(sf)).length);
}
report.allFilesTreesAndTypesMs = +(performance.now() - t).toFixed(1);

t = performance.now();
const diagnostics = project.program.getSemanticDiagnostics();
report.semanticDiagnosticsMs = +(performance.now() - t).toFixed(1);
report.semanticDiagnostics = diagnostics.length;

const edit = { update: [], tree: [], types: [], total: [] };
for (let n = 1; n <= EDITS; n++) {
  const i = (n * 37) % COMPONENTS;
  const text = authorComponent(i, ` v${n}`);
  writeFileSync(fileOf(i), text);
  const t0 = performance.now();
  const next = snapshot.update({ fileNotifications: { changed: [fileOf(i)] }, ensurePrograms: true });
  snapshot.dispose();
  snapshot = next;
  project = snapshot.getConfiguredProject(tsconfig);
  const t1 = performance.now();
  const sf = project.program.getSourceFile(fileOf(i));
  const nodes = collect(sf);
  const t2 = performance.now();
  const types = project.checker.getTypeAtLocation(nodes);
  const t3 = performance.now();
  if (!sf.text.includes(` v${n}`) || types.length !== nodes.length) throw new Error("stale tree after edit");
  edit.update.push(t1 - t0);
  edit.tree.push(t2 - t1);
  edit.types.push(t3 - t2);
  edit.total.push(t3 - t0);
}
report.editToTypes = Object.fromEntries(Object.entries(edit).map(([k, v]) => [k, stats(v)]));

const dataFile = join(siteDir, "src/author/lib/data.ts");
const original = readFileSync(dataFile, "utf8");
const labelType = () => {
  const sf = project.program.getSourceFile(fileOf(3));
  const node = collect(sf).find((x) => ast.isIdentifier(x) && x.text === "label");
  return project.checker.typeToString(project.checker.getTypeAtLocation(node));
};
const before = labelType();
writeFileSync(dataFile, original.replace("tagCount: item.tags.length", "tagCount: String(item.tags.length), extra: true"));
t = performance.now();
let next = snapshot.update({ fileNotifications: { changed: [dataFile] }, ensurePrograms: true });
snapshot.dispose();
snapshot = next;
project = snapshot.getConfiguredProject(tsconfig);
const after = labelType();
report.importedBodyEdit = { ms: +(performance.now() - t).toFixed(1), typeChangedInUneditedImporter: before !== after, before, after };
writeFileSync(dataFile, original);

let crash = "not attempted";
try {
  const children = execSync(
    `powershell -NoProfile -Command "Get-CimInstance Win32_Process -Filter 'ParentProcessId=${process.pid}' | Select-Object -ExpandProperty ProcessId"`,
    { encoding: "utf8" },
  ).split(/\s+/).filter(Boolean).map(Number);
  const names = execSync(
    `powershell -NoProfile -Command "Get-CimInstance Win32_Process -Filter 'ParentProcessId=${process.pid}' | Select-Object -ExpandProperty Name"`,
    { encoding: "utf8" },
  ).split(/\s+/).filter(Boolean);
  report.childProcesses = names;
  const target = children[names.findIndex((x) => /tsc|tsgo|typescript/i.test(x))];
  if (target) {
    process.kill(target);
    await new Promise((r) => setTimeout(r, 300));
    try {
      project.program.getSourceFile(fileOf(1));
      project.checker.getTypeAtLocation(collect(project.program.getSourceFile(fileOf(2))));
      crash = "no error after kill (answered from cache)";
    } catch (error) {
      crash = `${error?.constructor?.name}: ${String(error?.message).slice(0, 200)} code=${error?.code}`;
    }
  } else crash = "no compiler child found";
} catch (error) {
  crash = "probe failed: " + String(error?.message).slice(0, 200);
}
report.afterChildKilled = crash;

try { api.close(); report.close = "ok"; } catch (error) { report.close = String(error?.message).slice(0, 120); }
console.log(JSON.stringify(report, null, 1));
