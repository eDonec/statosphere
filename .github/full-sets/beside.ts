import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { pathToFileURL } from "node:url";
import { besideCase, type BesideCase } from "./beside-cases.ts";
import { buildKept, engineOf, type Finding, finish, isDev, listed, loader, serve } from "./shared.ts";

const [repo, seed, count] = process.argv.slice(2) as [string, string, string];
const load = loader(repo);
const { devFiles } = await load("test/helpers/dev-site.ts");
const { removeSite } = await load("test/helpers/site.ts");
const name = `beside-${seed}-${process.pid}`;
const all = Array.from({ length: Number(count) }, (_, n) => besideCase(n, Number(seed)));
const plainRoot = mkdtempSync(`${tmpdir()}/beside-`);
writeFileSync(`${plainRoot}/package.json`, '{ "type": "module" }\n');
let runs = 0;

async function inNode({ n, plain, parts }: BesideCase, order: string[], isAtOnce = false): Promise<string> {
  const at = `${plainRoot}/${(runs += 1)}`;
  mkdirSync(at);
  for (const [file, text] of Object.entries(plain)) writeFileSync(`${at}/${file}`, text);
  const shown: Record<string, string> = {};
  for (const file of order) { const { shown: own } = await import(pathToFileURL(`${at}/${file}-k${n}.ts`).href); if (own !== undefined) shown[file.slice(4)] = isAtOnce ? own() : own; }
  if (!isAtOnce) for (const id of Object.keys(shown)) shown[id] = (shown[id] as unknown as () => string)();
  return JSON.stringify(parts.map(({ id }) => shown[id]));
}
const ordersOf = (left: string[]): string[][] => (left.length === 0 ? [[]] : left.flatMap((one) => ordersOf(left.filter((other) => other !== one)).map((rest) => [one, ...rest])));
const startsOf = ({ parts }: BesideCase): string[][] => {
  const idsOf = (loads: string[]) => parts.filter((one) => loads.includes(one.load)).map(({ id }) => id);
  return ordersOf(idsOf(["idle", "visible", "interact", "media"])).map((late) => [...idsOf(["eager"]), ...late]);
};

const { root, cases, refused, warned } = await buildKept(repo, name, all, (kept) => ({
  ...devFiles,
  "package.json": '{ "name": "a-site", "type": "module" }\n',
  "src/pages/index.tsx": "export default () => <p>index</p>;\n",
  ...Object.assign({}, ...kept.map(({ files }) => files)),
}));
const server = await serve(repo, root);
const browser = await (await engineOf(repo)).launch();
const wrong: Finding[] = [];
const notes: string[] = [];
const textOf = (files: Record<string, string>): string => Object.entries(files).map(([file, text]) => `--- ${file}\n${text}`).join("");
for (const one of cases) {
  const faults: string[] = [];
  const want = await inNode(one, one.page);
  const url = new URL(`p-k${one.n}/`, server.url).href;
  const html = isDev ? await (await fetch(url)).text() : readFileSync(`${root}/dist/p-k${one.n}/index.html`, "utf8");
  const written = JSON.stringify(one.parts.map(({ id }) => new RegExp(`id="part${id}"[\\s\\S]*?<b[^>]*>1:([^<]*)</b>`).exec(html)?.[1] ?? "nothing"));
  const inHtml = JSON.stringify((JSON.parse(want) as string[]).map((text, at) => (one.parts[at]!.by === "handler" ? "-" : text)));
  if (written !== inHtml) faults.push(`HTML: ${written}, Node: ${inHtml}`);
  const byHand = one.parts.filter(({ load: when }) => when === "visible" || when === "interact");
  for (const order of ordersOf(byHand.map(({ id }) => id))) {
    const tab = await browser.newPage();
    const errors: string[] = [];
    tab.on("pageerror", ({ message }: Error) => errors.push(message));
    await tab.goto(url);
    const started = (id: string) => tab.waitForFunction((part: string) => document.querySelector(`#part${part}`)!.hasAttribute("data-enhanced"), id, { timeout: 5000 }).catch(() => errors.push(`${id} does not start`));
    const valueOf = Object.fromEntries(one.parts.map(({ id }, at) => [id, (JSON.parse(want) as string[])[at]]));
    const clicks: Record<string, number> = {};
    const click = async (id: string) => {
      clicks[id] = (clicks[id] ?? 1) + 1;
      await tab.evaluate((part: string) => document.querySelector<HTMLElement>(`#part${part} button`)!.click(), id);
      await tab.waitForTimeout(10);
      return tab.evaluate((part: string) => document.querySelector(`#part${part} b`)!.textContent as string, id) as Promise<string>;
    };
    const early = async (id: string) => {
      if (one.parts.find((part) => part.id === id)!.by !== "live") return;
      const text = await click(id);
      if (text !== `${clicks[id]}:${valueOf[id]}`) faults.push(`browser, ${id} clicked as soon as it starts${order.length > 0 ? `, started ${order.join(" then ")}` : ""}: ${text}, Node: ${valueOf[id]}`);
    };
    for (const { id } of one.parts.filter((part) => !byHand.includes(part))) { await started(id); await early(id); }
    for (const [at, id] of order.entries()) {
      const before = await tab.evaluate((ids: string[]) => ids.filter((part) => document.querySelector(`#part${part}`)!.hasAttribute("data-enhanced")), order.slice(at));
      if (before.length > 0) notes.push(`${one.n} started by itself: ${before.join()}`);
      if (one.parts.find((part) => part.id === id)!.load === "visible") await tab.evaluate((part: string) => document.querySelector(`#part${part}`)!.scrollIntoView(), id);
      else await tab.hover(`#part${id} button`);
      await started(id);
      await early(id);
    }
    const now: string[] = [];
    for (const { id } of one.parts) now.push(await click(id));
    const got = JSON.stringify(now.map((text) => text.replace(/^\d+:/, "")));
    if (now.some((text, at) => !text.startsWith(`${clicks[one.parts[at]!.id]}:`))) faults.push(`a click is lost: ${JSON.stringify(now)}`);
    else if (got !== want) faults.push(`browser${order.length > 0 ? `, started ${order.join(" then ")}` : ""}: ${got}, Node: ${want}`);
    if (errors.length > 0) faults.push(`ERROR ${errors.join(" / ")}`);
    await tab.close();
  }
  if (faults.length === 0 && one.n >= 50 && warned.has(one.n)) notes.push(`${one.n} WARNED though right ${one.name}: ${warned.get(one.n)}`);
  if (faults.length > 0 && warned.has(one.n)) notes.push(`${one.n} WARNED ${one.name}: ${warned.get(one.n)}`);
  else if (faults.length > 0) wrong.push({ id: String(one.n), what: `${one.name}\n${faults.join("\n")}\n${textOf(one.files)}` });
}
await browser.close();
await server.close();
removeSite(name);
const right = cases.length - wrong.length;
for (const [n, why] of refused) {
  const one = all[n]!;
  const ways = new Set<string>([await inNode(one, one.page)]);
  for (const order of startsOf(one)) for (const isAtOnce of [false, true]) ways.add(await inNode(one, order.map((id) => `part${id}`), isAtOnce));
  if (ways.size > 1 && one.parts.some(({ load: when }) => when !== "eager")) continue;
  refused.delete(n);
  wrong.push({ id: String(n), what: `REFUSED though right: ${one.name}\n${why}\n${textOf(one.files)}` });
}
rmSync(plainRoot, { recursive: true, force: true });
await finish({ total: all.length, right, wrong, refused: listed(refused), notes: [`${refused.size} refused where the order of the starts decides`, ...notes] });
