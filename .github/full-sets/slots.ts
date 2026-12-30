import { buildKept, engineOf, type Finding, finish, isDev, listed, loader, serve } from "./shared.ts";
import { caseOf, losesOf, moduleOf, steps, wantOf } from "./slots-cases.ts";

// usage: slots.ts <compiler> <seed> <count>: a page that builds may lose nothing that follows state and no handler.
const [repo, seed, count] = process.argv.slice(2) as [string, string, string];
const load = loader(repo);
const { devFiles } = await load("test/helpers/dev-site.ts");
const { removeSite } = await load("test/helpers/site.ts");
const perPage = 20;
const name = `slots-${seed}-${process.pid}`;
const all = Array.from({ length: Number(count) }, (_, n) => caseOf(n, Number(seed)));
const pagesOf = <T>(list: T[]): T[][] => Array.from({ length: Math.ceil(list.length / perPage) }, (_, at) => list.slice(at * perPage, (at + 1) * perPage));
const { root, cases, refused } = await buildKept(repo, name, all, (kept) => ({
  ...devFiles,
  ...Object.fromEntries(kept.map((one) => [`src/cases/k${one.n}.tsx`, moduleOf(one)])),
  "src/pages/index.tsx": "export default () => <p>index</p>;\n",
  ...Object.fromEntries(pagesOf(kept).map((on, at) => [`src/pages/p${at}.tsx`, `${on.map(({ n }) => `import { Case${n} } from "../cases/k${n}.tsx";`).join("\n")}\nexport default () => <main>${on.map(({ n }) => `<Case${n} />`).join("")}</main>;\n`])),
}));
const server = await serve(repo, root);
const browser = await (await engineOf(repo)).launch();
const wrong: Finding[] = [];
for (const [at, on] of pagesOf(cases).entries()) {
  const page = await browser.newPage();
  const errors: string[] = [];
  page.on("pageerror", ({ message }: Error) => errors.push(message));
  await page.goto(new URL(`p${at}/`, server.url).href);
  await page.waitForTimeout(isDev ? 600 : 250);
  for (const one of on) {
    const seen = errors.length;
    const faults: string[] = await page.evaluate(async ({ n, wants }: { n: number; wants: any[][] }) => {
      const found: string[] = [];
      const section = document.getElementById(`k${n}`) as HTMLElement;
      const pause = () => new Promise((done) => setTimeout(done, 0));
      const number = (selector: string): number => Number(section.querySelector(selector)?.textContent);
      for (const [step, want] of wants.entries()) {
        if (step > 0) { section.querySelector<HTMLElement>(".step")!.click(); await pause(); }
        for (const [at, use] of want.entries()) {
          const places = [...section.querySelectorAll<HTMLElement>(`.u[data-use="${at}"]`)];
          if (places.length !== use.count) found.push(`step ${step} use ${at}: ${places.length} in the page, want ${use.count}`);
          for (const place of places) {
            const first = place.firstElementChild as HTMLElement;
            const element = (first.className === "around" ? first.firstElementChild : first) as HTMLElement;
            const is = (what: string, got: unknown, wanted: unknown) => { if (wanted !== undefined && got !== wanted) found.push(`step ${step} use ${at}: ${what} is ${JSON.stringify(got)}, want ${JSON.stringify(wanted)}`); };
            for (const key of ["title", "class", "data-q"]) is(key, element.getAttribute(key), use[key]);
            is("the text", element.textContent, use.kids);
            const before = [number(".hits"), number(".owns"), Number(element.dataset.busy)] as const;
            element.click();
            await pause();
            is("a click", number(".hits") - before[0], use.hits);
            is("a click of its own", number(".owns") - before[1], use.owns);
            if (use.busy) is("the state of the part", Number(element.dataset.busy) - before[2], 1);
          }
        }
      }
      return found;
    }, { n: one.n, wants: wantOf(one) });
    if (errors.length > seen) faults.push(`ERROR ${errors.slice(seen).join(" / ")}`);
    if (faults.length > 0) wrong.push({ id: String(one.n), what: `${faults.slice(0, 6).join("\n")}\nlost by the model: ${losesOf(one).join(", ") || "nothing"}\n${moduleOf(one).slice(moduleOf(one).indexOf("export function"))}` });
  }
  if (errors.length > 0 && !wrong.some(({ what }) => what.includes("ERROR"))) wrong.push({ id: `p${at}`, what: `ERROR ${errors[0]}` });
  await page.close();
}
await browser.close();
await server.close();
removeSite(name);
const free = [...refused].filter(([n]) => losesOf(all[n]!).length === 0);
await finish({ total: all.length, right: cases.length - new Set(wrong.map(({ id }) => id)).size, wrong, refused: listed(refused), notes: [`${steps} steps; ${refused.size - free.length} refused where something is lost, ${free.length} where nothing is${free.length === 0 ? "" : `: ${free.map(([n, why]) => `${n} ${why.slice(0, 160)}`).join(" | ")}`}`] });
