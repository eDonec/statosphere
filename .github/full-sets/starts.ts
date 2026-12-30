import { buildKept, engineOf, type Finding, finish, isDev, listed, loader, serve } from "./shared.ts";
import { caseOf, moduleOf, steps, wantOf } from "./starts-cases.ts";

const [repo, seed, count] = process.argv.slice(2) as [string, string, string];
const load = loader(repo);
const { devFiles } = await load("test/helpers/dev-site.ts");
const { removeSite } = await load("test/helpers/site.ts");
const perPage = 20;
const name = `starts-${seed}-${process.pid}`;
const all = Array.from({ length: Number(count) }, (_, n) => caseOf(n, Number(seed)));
const pagesOf = <T>(list: T[]): T[][] => Array.from({ length: Math.ceil(list.length / perPage) }, (_, at) => list.slice(at * perPage, (at + 1) * perPage));
const { root, cases, refused } = await buildKept(repo, name, all, (kept) => ({
  ...devFiles,
  ...Object.fromEntries(kept.map((one) => [`src/cases/k${one.n}.tsx`, moduleOf(one)])),
  "src/seen.client.ts": `export default function seen(box: HTMLElement): void { const root = window as any; ((root.log ??= {})[Number(box.closest("section[id]")!.id.slice(1))] ??= []).push({ box, saw: [...box.querySelectorAll<HTMLElement>(".v")].map((one) => one.title + "=" + one.textContent) }); }\n`,
  "src/pages/index.tsx": "export default () => <p>index</p>;\n",
  ...Object.fromEntries(pagesOf(kept).map((on, at) => [`src/pages/p${at}.tsx`, `${on.map(({ n }) => `import { Case${n} } from "../cases/k${n}.tsx";`).join("\n")}\nexport default () => <main>${on.map(({ n }) => `<Case${n} />`).join("")}</main>;\n`])),
}));
const server = await serve(repo, root);
const browser = await (await engineOf(repo)).launch();
const wrong: Finding[] = [];
const orders: string[] = [];
for (const [at, on] of pagesOf(cases).entries()) {
  const page = await browser.newPage();
  const errors: string[] = [];
  page.on("pageerror", ({ message }: Error) => errors.push(message));
  await page.goto(new URL(`p${at}/`, server.url).href);
  await page.waitForTimeout(isDev ? 600 : 250);
  for (const one of on) {
    const seen = errors.length;
    const { faults, order } = await page.evaluate(async ({ n, wants }: { n: number; wants: string[][][] }) => {
      const faults: string[] = [];
      const order: string[][] = [];
      const section = document.getElementById(`k${n}`) as HTMLElement;
      const pause = () => new Promise((done) => setTimeout(done, 20));
      const all: Record<number, any[]> = ((window as any).log ??= {});
      for (const [step, want] of wants.entries()) {
        if (step > 0) { all[n] = []; section.querySelector<HTMLElement>(".step")!.click(); await pause(); }
        const boxes = [...section.querySelectorAll<HTMLElement>(".box")];
        const now = boxes.map((box) => [...box.querySelectorAll<HTMLElement>(".v")].map((one) => `${one.title}=${one.textContent}`));
        if (JSON.stringify(now) !== JSON.stringify(want)) faults.push(`step ${step} the page shows ${JSON.stringify(now)}, want ${JSON.stringify(want)}`);
        for (const note of all[n] ?? []) {
          if (typeof note === "string" || !note.box.classList.contains("box")) continue;
          const at = boxes.indexOf(note.box);
          if (at === -1) faults.push(`step ${step} a behaviour started on a box that is gone`);
          else if (note.saw.join() !== want[at]?.join()) faults.push(`step ${step} box ${at} at its start saw ${note.saw.join()}, want ${want[at]?.join()}`);
        }
        order.push((all[n] ?? []).map((note) => (typeof note === "string" ? note : `behaviour ${note.box.className || note.box.textContent}`)));
      }
      return { faults, order };
    }, { n: one.n, wants: Array.from({ length: steps }, (_, step) => wantOf(one, step)) });
    orders.push(JSON.stringify([String(one.n), order.map((list) => list.join(", "))]));
    if (errors.length > seen) faults.push(`ERROR ${errors.slice(seen).join(" / ")}`);
    if (faults.length > 0) wrong.push({ id: String(one.n), what: `${faults.slice(0, 6).join("\n")}\n${moduleOf(one).slice(moduleOf(one).indexOf("export function"))}` });
  }
  if (errors.length > 0 && !wrong.some(({ what }) => what.includes("ERROR"))) wrong.push({ id: `p${at}`, what: `ERROR ${errors[0]}` });
  await page.close();
}
await browser.close();
await server.close();
removeSite(name);
await finish({ total: all.length, right: cases.length - new Set(wrong.map(({ id }) => id)).size, wrong, refused: listed(refused), notes: orders });
