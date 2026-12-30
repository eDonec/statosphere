import { spawnSync } from "node:child_process";
import { cpSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { comparePages } from "./compare.mjs";
import { caseOf, moduleOf } from "./pages-cases.ts";
import { buildKept, finish, listed, loader } from "./shared.ts";

// usage: bytes.ts <new> <seed> <count> with OLD and KIND=handed|pages: each case on a page of its own, built by both.
const [repo, seed, count, out, skipText] = process.argv.slice(2) as [string, string, string, string?, string?];
const kind = process.env.KIND ?? "handed";
if (out !== undefined) {
  const load = loader(repo);
  const { devFiles } = await load("test/helpers/dev-site.ts");
  const { removeSite } = await load("test/helpers/site.ts");
  const { handedCases, handedModule } = await import(`${process.env.CASES}/test/helpers/handed-functions.ts`);
  const skip = new Set(JSON.parse(skipText!) as number[]);
  const all: { n: number }[] = kind === "handed" ? handedCases(Number(seed), Number(count)) : Array.from({ length: Number(count) }, (_, n) => caseOf(n, Number(seed)));
  const textOf = (one: any): string => (kind === "handed" ? handedModule(one) : moduleOf(one, undefined));
  const name = `bytes-${kind}-${seed}`;
  const { root, cases, refused } = await buildKept(repo, name, all.filter(({ n }) => !skip.has(n)), (kept) => ({
    ...devFiles,
    "src/pages/index.tsx": "export default () => <p>index</p>;\n",
    ...Object.fromEntries(kept.flatMap((one) => [
      [`src/cases/k${one.n}.tsx`, textOf(one)],
      [`src/pages/k${one.n}.tsx`, `import { Case${one.n} } from "../cases/k${one.n}.tsx";\nexport default () => <main><Case${one.n} /></main>;\n`],
    ])),
  }));
  cpSync(`${root}/dist`, out, { recursive: true });
  removeSite(name);
  await finish({ total: all.length, right: cases.length, wrong: [], refused: listed(refused) });
}
const old = process.env.OLD!;
const folder = mkdtempSync(`${tmpdir()}/bytes-`);
const run = (from: string, to: string, skip: number[]) => {
  rmSync(`${folder}/${to}`, { recursive: true, force: true });
  const { stdout, stderr } = spawnSync(process.execPath, [import.meta.filename, from, seed, count, `${folder}/${to}`, JSON.stringify(skip)], { encoding: "utf8", maxBuffer: 1e9, env: { ...process.env, CASES: old } });
  const said = stdout.split("RESULT")[1];
  if (said === undefined) throw new Error(`${from}: ${stdout}${stderr}`);
  return JSON.parse(said);
};
const first = run(old, "a", []);
const second = run(repo, "b", []);
const ids = (list: { id: string }[]): Set<string> => new Set(list.map(({ id }) => id));
const [refusedA, refusedB] = [ids(first.refused), ids(second.refused)];
const newly = second.refused.filter(({ id }: any) => !refusedA.has(id));
const freed = first.refused.filter(({ id }: any) => !refusedB.has(id));
if (newly.length + freed.length > 0) {
  const skip = [...new Set([...refusedA, ...refusedB])].map(Number);
  run(old, "a", skip);
  run(repo, "b", skip);
}
const found = comparePages(`${folder}/a`, `${folder}/b`, { ignoreProps: true });
rmSync(folder, { recursive: true });
const wrong = [
  ...newly.map(({ id, what }: any) => ({ id, what: `NEWLY REFUSED ${what}` })),
  ...found.html.filter(({ visible }) => visible || kind === "handed").map(({ id, visible, what }) => ({ id, what: `HTML${visible ? "" : ", only in markers or templates"} ${what}` })),
  ...[...found.larger, ...found.gained].map(({ id, js, gz }) => ({ id, what: `LARGER SCRIPT ${js} B, ${gz} B gzip` })),
];
await finish({
  total: first.total,
  right: found.same - 1,
  wrong,
  refused: second.refused,
  notes: [`${found.pages} pages, ${found.same} the same, ${found.html.length} with other HTML (${found.html.filter(({ visible }) => visible).length} of them visible), ${found.larger.length} with a larger script, ${found.smaller.length} with a smaller one, ${found.sameSize.length} with another of the same size; script ${found.bytes.join(" -> ")} B gzip; ${first.refused.length} refused by the first, ${second.refused.length} by the second, ${freed.length} no longer refused`],
});
