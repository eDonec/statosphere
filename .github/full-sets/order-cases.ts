const random = (seed: number) => () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
export interface Page { parts: number[]; late: boolean; still: boolean; bare: number[] }
export interface OrderCase { n: number; name: string; files: Record<string, string>; plain: Record<string, string>; pages: Page[]; roots: number[][] }
const forms = ["bare", "bare", "called", "read", "again", "all", "space"] as const;
type Form = (typeof forms)[number];

export function orderCase(n: number, seed: number): OrderCase {
  const next = random(seed * 100_057 + n);
  const upTo = (most: number): number => Math.floor(next() * most);
  const pick = <T>(list: readonly T[]): T => list[upTo(list.length)] as T;
  const some = (most: number, from: number[]): number[] => { const left = [...from]; return Array.from({ length: Math.min(most, left.length) }, () => left.splice(upTo(left.length), 1)[0] as number); };
  const count = 3 + upTo(6);
  const ids = Array.from({ length: count }, (_, at) => at);
  const back = pick([true, false, false]);
  const edges = ids.map((at) => some(upTo(4), ids.filter((to) => to > at || (back && to !== at && next() < 0.3))));
  const reach = ids.map((at) => { const seen = new Set<number>(); const walk = (one: number): void => { for (const to of edges[one] as number[]) if (!seen.has(to)) { seen.add(to); walk(to); } }; walk(at); return seen; });
  const cyclic = ids.some((at) => reach[at]?.has(at));
  const pageCount = pick([1, 2, 2, 3]);
  const held = pageCount === 1 && pick([true, false]);
  const list = held ? "list" : `(globalThis as unknown as { order${n}: string[] }).order${n}`;
  const used = new Set<Form>();
  const modules = Object.fromEntries(ids.map((at) => {
    const lines: string[] = [];
    const after: string[] = [];
    const loads: string[] = [];
    for (const to of edges[at] as number[]) {
      const form = pick(forms.filter((one) => one !== "read" || !reach[to]?.has(at)));
      used.add(form);
      const from = `"./m${to}-k${n}.ts"`;
      if (form === "bare") lines.push(`import ${from};`);
      if (form === "called") { lines.push(`import { v${to} } from ${from};`); after.push(`export const f${at}x${to} = () => v${to};`); }
      if (form === "read") { lines.push(`import { v${to} } from ${from};`); loads.push(`v${to}`); }
      if (form === "again") lines.push(`export { v${to} as w${at}x${to} } from ${from};`);
      if (form === "all") lines.push(`export * from ${from};`);
      if (form === "space") { lines.push(`import * as s${to} from ${from};`); after.push(`export const g${at}x${to} = () => s${to}.v${to};`); }
    }
    const own = [
      held ? `import { list } from "./list-k${n}.ts";` : "",
      ...lines,
      held ? "" : `${list} ??= [];`,
      `${list}.push("m${at}");`,
      `export const v${at} = ${["1", ...loads].join(" + ")};`,
      `export const t${at} = ${list}.join(" ");`,
      ...after,
    ].filter((line) => line !== "");
    return [`m${at}-k${n}.ts`, `${own.join("\n")}\n`];
  }));
  if (held) modules[`list-k${n}.ts`] = "export const list: string[] = [];\n";
  const roots = Array.from({ length: 1 + upTo(3) }, () => some(pick([1, 1, 2]), ids));
  const pages: Page[] = Array.from({ length: pageCount }, () => {
    const still = pick([true, false, false, false]);
    const parts = some(pick([1, 1, 2]), roots.map((_, at) => at));
    return { parts, still, late: !still && pick([true, false, false]), bare: still ? some(upTo(3), ids) : [] };
  });
  const plain: Record<string, string> = { ...modules };
  const files: Record<string, string> = Object.fromEntries(Object.entries(modules).map(([name, text]) => [`src/cases/${name}`, text]));
  for (const [at, from] of roots.entries()) {
    const imports = from.map((one) => `import { t${one} } from "./m${one}-k${n}.ts";\n`).join("");
    const shown = from.map((one) => `t${one}`).join(' + "|" + ');
    plain[`part${at}-k${n}.ts`] = `${imports}export const part${at} = ${shown};\n`;
    files[`src/cases/part${at}-k${n}.tsx`] = `${imports}export function Part${at}() {\n  let n = $state(1);\n  return <p id="part${at}"><button type="button" onClick={() => { n += 1; }}>{n}</button><b>{n + ":" + ${shown}}</b></p>;\n}\nexport function Still${at}() { return <p id="part${at}"><b>{"1:" + ${shown}}</b></p>; }\n`;
  }
  for (const [at, page] of pages.entries()) {
    const bare = page.bare.map((one) => `import "FROMm${one}-k${n}.ts";\n`).join("");
    plain[`page${at}-k${n}.ts`] = `${bare.replaceAll("FROM", "./")}${page.parts.map((one) => `import { part${one} } from "./part${one}-k${n}.ts";\n`).join("")}export const shown = { ${page.parts.map((one) => `part${one}`).join(", ")} };\n`;
    const kind = page.still ? "Still" : "Part";
    const last = page.parts.length - 1;
    files[`src/pages/p${at}-k${n}.tsx`] = `${bare.replaceAll("FROM", "../cases/")}${page.parts.map((one) => `import { ${kind}${one} } from "../cases/part${one}-k${n}.tsx";\n`).join("")}export default () => <main>${page.parts.map((one, place) => `<${kind}${one}${page.late && place === last ? ' load="visible"' : ""} />`).join("")}</main>;\n`;
  }
  const name = [`${pageCount} pages`, `${count} modules`, ...(cyclic ? ["cycle"] : []), ...(held ? ["list in a module"] : []), ...(pages.some(({ late }) => late) ? ["late"] : []), ...(pages.some(({ parts }) => parts.length > 1) ? ["two parts"] : []), [...used].sort().join("+")].join(", ");
  return { n, name, files, plain, pages, roots };
}
