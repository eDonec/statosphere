import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { pathToFileURL } from "node:url";
import { orderCase, type OrderCase } from "./order-cases.ts";
import { buildKept, engineOf, type Finding, finish, isDev, listed, loader, serve } from "./shared.ts";

const [repo, seed, count] = process.argv.slice(2) as [string, string, string];
const load = loader(repo);
const { devFiles } = await load("test/helpers/dev-site.ts");
const { removeSite } = await load("test/helpers/site.ts");
const name = `order-${seed}-${process.pid}`;
const all = Array.from({ length: Number(count) }, (_, n) => orderCase(n, Number(seed)));
const plainRoot = mkdtempSync(`${tmpdir()}/order-`);
writeFileSync(`${plainRoot}/package.json`, '{ "type": "module" }\n');
let runs = 0;
type Shown = Record<string, string>;

async function inNode({ n, plain }: OrderCase, order: number[]): Promise<Shown[]> {
  const at = `${plainRoot}/${(runs += 1)}`;
  mkdirSync(at);
  for (const [file, text] of Object.entries(plain)) writeFileSync(`${at}/${file}`, text);
  delete (globalThis as Record<string, unknown>)[`order${n}`];
  const shown: Shown[] = [];
  for (const page of order) shown[page] = (await import(pathToFileURL(`${at}/page${page}-k${n}.ts`).href)).shown;
  return shown;
}
const ordersOf = (left: number[]): number[][] => [[], ...left.flatMap((one) => ordersOf(left.filter((other) => other !== one)).map((rest) => [one, ...rest]))];

const { root, cases, refused, warned } = await buildKept(repo, name, all, (kept) => ({
  ...devFiles,
  "package.json": '{ "name": "a-site", "type": "module" }\n',
  "src/pages/index.tsx": "export default () => <p>index</p>;\n",
  ...Object.assign({}, ...kept.map(({ files }) => files)),
}));
const server = await serve(repo, root);
const browser = await (await engineOf(repo)).launch();
const wrong: Finding[] = [];
const kinds = { html: 0, browser: 0, pages: 0 };
for (const one of cases) {
  const faults: string[] = [];
  const orders = ordersOf(one.pages.map((_, at) => at)).filter((order) => order.length > 0);
  const right = [];
  for (const order of orders) right.push(await inNode(one, order));
  for (const [at, page] of one.pages.entries()) {
    kinds.pages += 1;
    const alone = right[orders.findIndex((order) => order.length === 1 && order[0] === at)]![at]!;
    const html = isDev ? await (await fetch(new URL(`p${at}-k${one.n}/`, server.url))).text() : readFileSync(`${root}/dist/p${at}-k${one.n}/index.html`, "utf8");
    const written = page.parts.map((part) => new RegExp(`id="part${part}"[\\s\\S]*?<b[^>]*>1:([^<]*)</b>`).exec(html)?.[1] ?? "nothing");
    const ways = new Set(right.filter((shown) => shown[at] !== undefined).map((shown) => JSON.stringify(page.parts.map((part) => shown[at]![`part${part}`]))));
    if (!ways.has(JSON.stringify(written))) { kinds.html += 1; faults.push(`page ${at}, HTML: ${JSON.stringify(written)}, Node: ${[...ways].slice(0, 3).join(" or ")}`); }
    if (page.still) continue;
    const tab = await browser.newPage();
    const errors: string[] = [];
    tab.on("pageerror", ({ message }: Error) => errors.push(message));
    await tab.goto(new URL(`p${at}-k${one.n}/`, server.url).href);
    await tab.waitForFunction(() => document.querySelector("[data-c]:not([data-enhanced])") === null, undefined, { timeout: 5000 }).catch(() => errors.push("a part does not start"));
    const now: string[] = [];
    for (const part of page.parts) {
      await tab.evaluate((id: string) => document.querySelector<HTMLElement>(`#${id} button`)!.click(), `part${part}`);
      await tab.waitForTimeout(10);
      now.push(await tab.evaluate((id: string) => document.querySelector(`#${id} b`)!.textContent as string, `part${part}`));
    }
    const want = page.parts.map((part) => `2:${alone[`part${part}`]}`);
    if (JSON.stringify(now) !== JSON.stringify(want)) { kinds.browser += 1; faults.push(`page ${at}, browser${page.late ? ", late" : ""}: ${JSON.stringify(now)}, Node: ${JSON.stringify(want)}`); }
    if (errors.length > 0) faults.push(`page ${at}, ERROR ${errors.join(" / ")}`);
    await tab.close();
  }
  if (faults.length > 0) wrong.push({ id: String(one.n), what: `${one.name}\n${faults.join("\n")}\n${Object.entries(one.files).map(([file, text]) => `--- ${file}\n${text}`).join("")}` });
}
await browser.close();
await server.close();
removeSite(name);
rmSync(plainRoot, { recursive: true, force: true });
const rightCases = cases.length - wrong.length;
for (const [n, why] of refused) wrong.push({ id: String(n), what: `REFUSED though right: ${all[n]!.name}\n${why}\n${Object.entries(all[n]!.files).map(([file, text]) => `--- ${file}\n${text}`).join("")}` });
await finish({ total: all.length, right: rightCases, wrong, refused: listed(new Map()), notes: [`${kinds.pages} pages, ${kinds.html} with a wrong order in the HTML, ${kinds.browser} in the browser, ${refused.size} groups refused`, ...[...warned].map(([n, why]) => `${n} WARNED ${why}`)] });
