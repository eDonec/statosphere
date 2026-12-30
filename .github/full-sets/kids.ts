import { casesOf } from "./kids-cases.ts";
import { buildKept, engineOf, type Finding, finish, isDev, listed, loader, serve } from "./shared.ts";

const [repo, seed, count] = process.argv.slice(2) as [string, string, string];
const load = loader(repo);
const { devFiles } = await load("test/helpers/dev-site.ts");
const { removeSite } = await load("test/helpers/site.ts");
const name = `kids-${seed}-${process.pid}`;
const all = casesOf(seed, Number(count));
const { root, cases, refused } = await buildKept(repo, name, all, (kept) => ({
  ...devFiles,
  "src/pages/index.tsx": "export default () => <p>index</p>;\n",
  ...Object.fromEntries(kept.flatMap(({ n, source, whole }) => whole ? [[`src/pages/k${n}.tsx`, source]] : [[`src/cases/k${n}.tsx`, source], [`src/pages/k${n}.tsx`, `import { Case${n} } from "../cases/k${n}.tsx";\nexport default () => <Case${n} />;\n`]])),
}));
const server = await serve(repo, root);
const browser = await (await engineOf(repo)).launch();
const wrong: Finding[] = [];
const queue = [...cases];
await Promise.all(Array.from({ length: isDev ? 1 : 3 }, async () => {
  const page = await browser.newPage();
  let errors: string[] = [];
  page.on("pageerror", ({ message }: Error) => errors.push(message));
  for (let one = queue.shift(); one !== undefined; one = queue.shift()) {
    errors = [];
    await page.goto(new URL(`k${one.n}/`, server.url).href);
    await page.waitForTimeout(isDev ? 400 : 60);
    const shown: string[] = await page.evaluate(async ({ actions, at }: { actions: string[]; at: string }) => {
      const read = (node: Node): string => [...node.childNodes].map((child) => {
        if (child.nodeType === 3) return (child as Text).data;
        if (child.nodeType !== 1 || /^(button|template|script|style)$/i.test((child as Element).tagName)) return "";
        if ((child as Element).tagName === "SPAN") return read(child);
        return `${(child as Element).tagName.toLowerCase()}(${read(child)})`;
      }).join("");
      const said: string[] = [];
      for (const action of actions) {
        if (action !== "") for (const button of document.querySelectorAll<HTMLElement>(`button.${action}, button#${action}`)) button.click();
        await new Promise((done) => setTimeout(done, 5));
        said.push(read(document.querySelector(at)!));
      }
      return said;
    }, { actions: one.actions, at: one.at });
    const at = shown.findIndex((text, step) => text !== one.wants[step]);
    if (at < 0 && errors.length === 0) continue;
    const seen = at < 0 ? "" : `after ${one.actions.slice(1, at + 1).join(", ") || "loading"} the page shows ${shown[at]}, want ${one.wants[at]}`;
    wrong.push({ id: String(one.n), what: `${one.name}\n${errors.length === 0 ? "" : `ERROR ${errors[0]} (${errors.length})\n`}${seen}\n${one.source}\n${JSON.stringify(one.spec)}` });
  }
  await page.close();
}));
await browser.close();
await server.close();
removeSite(name);
await finish({ total: all.length, right: cases.length - wrong.length, wrong, refused: listed(refused).map(({ id, what }) => ({ id, what: `${what}\n${all[Number(id)]!.name}` })) });
