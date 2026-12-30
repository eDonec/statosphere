import { buildKept, engineOf, type Finding, finish, isDev, listed, loader, serve } from "./shared.ts";

const [repo, seedText, countText] = process.argv.slice(2) as [string, string, string];
const seed = Number(seedText);
const load = loader(repo);
const { devFiles } = await load("test/helpers/dev-site.ts");
const { removeSite } = await load("test/helpers/site.ts");
const { handedCases, handedModule, handedSteps, playHanded } = await import(`${process.env.CASES ?? repo}/test/helpers/handed-functions.ts`);
const perPage = 40;
const name = `handed-${seed}-${process.pid}`;
const all = handedCases(seed, Number(countText));
const { root, cases, refused } = await buildKept<any>(repo, name, all, (kept) => ({
  ...devFiles,
  ...Object.fromEntries(kept.map((one) => [`src/cases/k${one.n}.tsx`, handedModule(one)])),
  "src/pages/index.tsx": "export default () => <p>index</p>;\n",
  ...Object.fromEntries(
    Array.from({ length: Math.ceil(kept.length / perPage) }, (_, at) => kept.slice(at * perPage, (at + 1) * perPage)).map((on, at) => [
      `src/pages/p${at}.tsx`,
      `${on.map(({ n }) => `import { Case${n} } from "../cases/k${n}.tsx";`).join("\n")}\nexport default () => <main>${on.map(({ n }) => `<Case${n} />`).join("")}</main>;\n`,
    ]),
  ),
}));
const server = await serve(repo, root);
const browser = await (await engineOf(repo)).launch();
const wrong: Finding[] = [];
const notes: string[] = [];
for (let at = 0; at * perPage < cases.length; at++) {
  const page = await browser.newPage();
  page.on("pageerror", ({ message }: Error) => wrong.push({ id: `p${at}`, what: `page error ${message}` }));
  await page.goto(new URL(`p${at}/`, server.url).href);
  await page.waitForFunction(() => [...(globalThis as any).document.querySelectorAll("[data-c]:not([data-load])")].every((one: any) => one.hasAttribute("data-enhanced")), undefined, { timeout: 15_000 }).catch(() => notes.push(`p${at}: not every component was marked as started`));
  if (isDev) await page.waitForTimeout(300);
  for (const what of (await page.evaluate(playHanded, cases.slice(at * perPage, (at + 1) * perPage).map((one: any) => ({ n: one.n, steps: handedSteps(one, seed) })))) as string[]) {
    const n = Number(/case (\d+)/.exec(what)?.[1]);
    wrong.push({ id: String(n), what: `${what}\n${JSON.stringify(all[n])}` });
  }
  await page.close();
}
await browser.close();
await server.close();
removeSite(name);
await finish({ total: all.length, right: cases.length - new Set(wrong.filter(({ id }) => !id.startsWith("p")).map(({ id }) => id)).size, wrong, refused: listed(refused), notes });
