import { readFileSync } from "node:fs";
import { buildKept, engineOf, finish, isDev, listed, loader, serve } from "./shared.ts";
import type { Case } from "./values-cases.ts";

// PLAY=1 plays the pages of pages-cases.ts, from seed 5000 those with `<Slot>`.
const { caseOf, moduleOf, steps }: { caseOf(n: number, seed: number): Case; moduleOf(one: Case, step: number | undefined): string; steps: number } = await import(process.env.PLAY === "1" ? "./pages-cases.ts" : "./values-cases.ts");
const [repo, seedText, countText] = process.argv.slice(2) as [string, string, string];
const load = loader(repo);
const { devFiles } = await load("test/helpers/dev-site.ts");
const { removeSite } = await load("test/helpers/site.ts");
const perPage = 20;
const all = Array.from({ length: Number(countText) }, (_, n) => caseOf(n, Number(seedText)));
const nameOf = (step: number | undefined): string => `values-${seedText}-${process.pid}-${step ?? "sut"}`;
const filesOf = (step: number | undefined) => (kept: Case[]): Record<string, string> => ({
  ...devFiles,
  ...Object.fromEntries(kept.map((one) => [`src/cases/k${one.n}.tsx`, moduleOf(one, step)])),
  "src/pages/index.tsx": "export default () => <p>index</p>;\n",
  ...Object.fromEntries(
    Array.from({ length: Math.ceil(kept.length / perPage) }, (_, at) => kept.slice(at * perPage, (at + 1) * perPage)).map((on, at) => [
      `src/pages/p${at}.tsx`,
      `${on.map(({ n }) => `import { Case${n} } from "../cases/k${n}.tsx";`).join("\n")}\nexport default function Page() {\n  return <main>${on.map(({ n }) => `<Case${n} />`).join("")}</main>;\n}\n`,
    ]),
  ),
});
const refused = new Map<number, string>();
let cases = all;
let roots: string[] = [];
for (;;) {
  const before = cases.length;
  roots = [];
  for (const step of [undefined, ...Array.from({ length: steps }, (_, at) => at)]) {
    const built = await buildKept(repo, nameOf(step), cases, filesOf(step));
    for (const [n, why] of built.refused) refused.set(n, `${step === undefined ? "" : `(oracle ${step}) `}${why}`);
    cases = built.cases;
    roots.push(built.root);
  }
  if (cases.length === before) break;
}
const normal = `(section) => {
  const ids = new Map();
  const own = /^data-(c|p|o|r|x|b|k|t|d|q|s|l|enhanced)$|^data-(p|o|r)-/;
  const name = (value) => value.replace(/\\bs\\d+(-r[\\d_]+)*\\b/g, (id) => { if (!ids.has(id)) ids.set(id, "#" + ids.size); return ids.get(id); });
  const css = (value) => { const one = document.createElement("i"); one.style.cssText = value; return one.style.cssText.replace(/\\s+|;$/g, ""); };
  const write = (node) => {
    if (node.nodeType === 3) return name(node.data);
    if (node.nodeType !== 1 || node.localName === "template" || node.localName === "script") return "";
    const attributes = [...node.attributes].filter(({ name }) => !own.test(name) && !(name === "class" && node.getAttribute("class") === "") && !(node.localName === "input" && name === "value")).map(({ name: key, value }) => key + "=" + JSON.stringify(name(key === "style" ? css(value) : value))).sort();
    if (node.localName === "input") attributes.push("VALUE=" + name(node.value));
    if (node.localName === "span" && attributes.length === 0) return [...node.childNodes].map(write).join("");
    return "<" + [node.localName, ...attributes].join(" ") + ">" + [...node.childNodes].map(write).join("") + "</>";
  };
  return write(section);
}`;
const server = await serve(repo, roots[0]!);
const browser = await (await engineOf(repo)).launch();
const faults = new Map<number, string>();
for (let at = 0; at * perPage < cases.length; at++) {
  const page = await browser.newPage();
  const errors: string[] = [];
  page.on("pageerror", (error: Error) => errors.push(`${error.message} ${(error.stack ?? "").split("\n")[1] ?? ""}`));
  page.on("console", (message: { type(): string; text(): string }) => {
    if (message.type() === "error" && !/404|Failed to load/.test(message.text())) errors.push(message.text());
  });
  const on = cases.slice(at * perPage, (at + 1) * perPage);
  const path = `/p${at}/`;
  if (!(await page.goto(new URL(path, server.url).href, { timeout: 20_000 }).then(() => true, () => false))) {
    for (const { n } of on) faults.set(n, "HANGS (or shares a page with one that does)");
    continue;
  }
  await page.waitForTimeout(isDev ? 600 : 250);
  for (const c of on) {
    for (let step = 0; step < steps && !faults.has(c.n); step++) {
      const html = readFileSync(`${roots[step + 1]}/dist${path}index.html`, "utf8");
      const seen = errors.length;
      const [got, want] = await page.evaluate(async ({ n, step, html, normal }: { n: number; step: number; html: string; normal: string }) => {
        const write = (0, eval)(normal) as (node: Element) => string;
        const section = document.getElementById(`k${n}`) as Element;
        const visible = (selector: string): HTMLElement[] => [...section.querySelectorAll<HTMLElement>(selector)];
        if (step > 0) for (const button of visible(".step")) if (button.isConnected) button.click();
        await new Promise((done) => setTimeout(done, 0));
        for (const button of visible(".log")) button.click();
        await new Promise((done) => setTimeout(done, 0));
        const other = new DOMParser().parseFromString(html, "text/html").getElementById(`k${n}`) as Element;
        return [write(section), write(other)];
      }, { n: c.n, step, html, normal });
      if (errors.length > seen) faults.set(c.n, `step ${step} ERROR ${errors.slice(seen).join(" / ")}`);
      else if (got !== want) faults.set(c.n, `step ${step}\n  got  ${got}\n  want ${want}`);
    }
  }
  if (errors.length > 0 && !on.some(({ n }) => faults.has(n))) faults.set(on[0]!.n, `page ${path} ERROR ${errors[0]}`);
  await page.close();
}
await browser.close();
await server.close();
for (const step of [undefined, 0, 1, 2, 3]) removeSite(nameOf(step));
await finish({ total: all.length, right: cases.length - faults.size, wrong: [...faults].map(([n, what]) => ({ id: String(n), what: `${what}\n${moduleOf(all[n]!, undefined)}` })), refused: listed(refused) });
