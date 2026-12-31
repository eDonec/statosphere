const random = (seed: number) => () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
export type Load = "eager" | "idle" | "visible" | "interact" | "media";
export interface Part { id: string; role: "copy" | "change" | "copy after" | "other"; load: Load; by: "text" | "handler" | "live" }
export interface BesideCase { n: number; name: string; files: Record<string, string>; plain: Record<string, string>; parts: Part[]; page: string[] }
const things = {
  member: { text: 'const held = { seen: "a" };', name: "held", change: (by: string) => `held.seen += "${by}";`, reads: ["held.seen", "({ ...held }).seen", "take(held)"], take: "export const take = (one: { seen: string }): string => one.seen;" },
  list: { text: 'const list = ["a"];', name: "list", change: (by: string) => `list.push("${by}");`, reads: ['list.join("")', "list.length", "take(list)"], take: 'export const take = (one: string[]): string => one.join("");' },
  map: { text: 'const all = new Map([["seen", "a"]]);', name: "all", change: (by: string) => `all.set("seen", all.get("seen") + "${by}");`, reads: ['all.get("seen")', '[...all.values()].join("")'], take: "" },
};
const attribute: Record<Load, string> = { eager: "", idle: ' load="idle"', visible: ' load="visible"', interact: ' load="interact"', media: ' load={{ media: "(min-width: 1px)" }}' };

export function besideCase(n: number, seed: number): BesideCase {
  const next = random(seed * 100_069 + n);
  const pick = <T>(list: readonly T[]): T => list[Math.floor(next() * list.length)] as T;
  const mixed = <T>(list: readonly T[]): T[] => { const left = [...list]; return Array.from({ length: left.length }, () => left.splice(Math.floor(next() * left.length), 1)[0] as T); };
  const thing = pick(Object.values(things));
  const eager = n % 2 === 0;
  const handlers = n < 50 ? "none" : pick(["change", "change", "both"] as const);
  const isLive = handlers === "change" && pick([true, false]);
  const byOf = (role: Part["role"]): Part["by"] => (role === "other" || handlers === "none" ? "text" : role === "change" || handlers === "both" ? "handler" : isLive ? "live" : "text");
  const roles = mixed(["copy", "change", ...(pick([true, false]) ? [pick(["copy", "change", "copy after", "other"] as const)] : [])] as Part["role"][]);
  const names = mixed(["A", "B", "C"]);
  const parts = roles.map((role, at): Part => ({ id: names[at] as string, role, by: byOf(role), load: eager ? "eager" : pick(["eager", "idle", "visible", "visible", "interact", "interact", "media"] as const) }));
  if (!eager && parts.every(({ load }) => load === "eager")) (pick(parts) as Part).load = "visible";
  if (parts.some(({ load }) => load === "idle")) for (const part of parts) if (part.load === "media") part.load = "visible";
  const a = `./a-k${n}.ts`;
  const modules: Record<string, string> = { [`a-k${n}.ts`]: `${thing.text}\nexport { ${thing.name} };\n` };
  if (thing.take !== "") modules[`t-k${n}.ts`] = `${thing.take}\n`;
  const first = (parts.find(({ role }) => role === "change") as Part).id;
  const files: Record<string, string> = {};
  const plain: Record<string, string> = {};
  for (const { id, role, by } of parts) {
    const read = pick(by === "live" ? thing.reads.filter((one) => !one.startsWith("take")) : thing.reads);
    const called = by === "handler" && role === "change";
    modules[`m${id}-k${n}.ts`] = role === "other" ? `export const v${id} = "o";\n`
      : role === "change" ? `import { ${thing.name} } from "${a}";\n${thing.change(id.toLowerCase())}\nexport const v${id} = ${called ? '() => "done"' : '"done"'};\n`
      : `${role === "copy after" ? `import "./m${first}-k${n}.ts";\n` : ""}import { ${thing.name} } from "${a}";\n${read.startsWith("take") ? `import { take } from "./t-k${n}.ts";\n` : ""}export const v${id} = ${by === "live" ? "0" : read};\n`;
    const value = by === "live" ? read : `v${id}${called ? "()" : ""}`;
    const from = by === "live" ? `${role === "copy after" ? `import "./m${first}-k${n}.ts";\n` : ""}import { ${thing.name} } from "${a}";\n` : `import { v${id} } from "./m${id}-k${n}.ts";\n`;
    files[`src/cases/part${id}-k${n}.tsx`] = `${from}export function Part${id}() {\n  let n = $state(1);\n${by === "handler" ? '  let got = $state("-");\n' : ""}  return <p id="part${id}"><button type="button" onClick={() => { n += 1;${by === "handler" ? ` got = String(${value});` : ""} }}>{n}</button><b>{n + ":" + ${by === "handler" ? "got" : value}}</b></p>;\n}\n`;
    plain[`part${id}-k${n}.ts`] = `${from}export const shown = () => String(${value});\n`;
  }
  const placed = pick([true, false]) ? parts : mixed(parts);
  const body = `export default () => <main>${placed.map(({ id, load }) => `${load === "eager" ? "" : '<div style="height: 3000px"></div>'}<Part${id}${attribute[load]} />`).join("")}<div style="height: 3000px"></div></main>;\n`;
  for (const [name, text] of Object.entries(modules)) { files[`src/cases/${name}`] = text; plain[name] = text; }
  const shared = pick([true, false]) ? pick(parts).id : undefined;
  if (shared !== undefined) files[`src/pages/q-k${n}.tsx`] = `import { Part${shared} } from "../cases/part${shared}-k${n}.tsx";\nexport default () => <main><Part${shared} /></main>;\n`;
  const idOf = (role: string): string => (parts.find((one) => one.role === role) as Part).id;
  const [start, fill] = [`m${idOf("copy")}`, `m${idOf("change")}`];
  const direct = pick([[], [], [start], [fill], [start, fill], [fill, start]]);
  const before = pick([true, false]);
  const own = parts.map(({ id }) => `part${id}`);
  const page = before ? [...direct, ...own] : [...own, ...direct];
  files[`src/pages/p-k${n}.tsx`] = `${page.map((one) => (one.startsWith("part") ? `import { P${one.slice(1)} } from "../cases/${one}-k${n}.tsx";\n` : `import "../cases/${one}-k${n}.ts";\n`)).join("")}${body}`;
  const at = (role: string) => parts.findIndex((one) => one.role === role);
  return { n, files, plain, parts, page, name: `${handlers === "none" ? "" : `handlers need ${handlers}${isLive ? ", shown live" : ""} / `}${eager ? "eager" : "late"} / copy ${at("copy") < at("change") ? "before" : "after"} the change / ${parts.map(({ id, role, load }) => `${id} ${role} ${load}`).join(", ")} / placed ${placed.map(({ id }) => id).join("")} / ${thing.name}${shared === undefined ? "" : ` / ${shared} on another page`}${direct.length === 0 ? "" : ` / page imports ${direct.map((one) => (one === start ? "copy" : "change")).join(" and ")} ${before ? "before" : "after"}`}` };
}
