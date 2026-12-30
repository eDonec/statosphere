import { buildKept, engineOf, type Finding, finish, isDev, listed, loader, serve } from "./shared.ts";
import { familyCase } from "./family-cases.ts";
import { legitCase } from "./legit-cases.ts";
import { caseOf } from "./more-cases.ts";
import { readsCase } from "./reads-cases.ts";

const [repo, seed, count] = process.argv.slice(2) as [string, string, string];
const load = loader(repo);
const { devFiles } = await load("test/helpers/dev-site.ts");
const { removeSite } = await load("test/helpers/site.ts");
const perPage = 20;
const kind = process.env.MORE ?? "modules";
const name = `${kind}-${seed}-${process.pid}`;
const all = Array.from({ length: Number(count) }, (_, n) => (kind === "family" ? familyCase(n, Number(seed)) : kind === "legit" ? legitCase(n, Number(seed)) : kind === "reads" ? readsCase(n, Number(seed)) : caseOf(kind, n, Number(seed))));
const pagesOf = <T>(list: T[]): T[][] => Array.from({ length: Math.ceil(list.length / perPage) }, (_, at) => list.slice(at * perPage, (at + 1) * perPage));
const { root, cases, refused, warned } = await buildKept(repo, name, all, (kept) => ({
  ...devFiles,
  "package.json": '{ "name": "a-site", "type": "module" }\n',
  ...Object.assign({}, ...kept.map(({ files }) => files)),
  "src/pages/index.tsx": "export default () => <p>index</p>;\n",
  ...Object.fromEntries(pagesOf(kept).map((on, at) => [`src/pages/p${at}.tsx`, `${on.map(({ n }) => `import { Case${n} } from "../cases/k${n}.tsx";`).join("\n")}\nexport default () => <main>${on.map(({ n }) => `<Case${n} />`).join("")}</main>;\n`])),
}));
const server = await serve(repo, root);
const browser = await (await engineOf(repo)).launch();
const wrong: Finding[] = [];
const apart: string[] = [];
for (const [at, on] of pagesOf(cases).entries()) {
  const page = await browser.newPage();
  const errors: string[] = [];
  page.on("pageerror", ({ message }: Error) => errors.push(message));
  await page.goto(new URL(`p${at}/`, server.url).href);
  await page.waitForTimeout(isDev ? 600 : 250);
  for (const one of on) {
    const seen = errors.length;
    const faults: string[] = await page.evaluate(async ({ n, wants, still }: { n: number; wants: string[][]; still: string | undefined }) => {
      const faults: string[] = [];
      const section = document.getElementById(`k${n}`) as HTMLElement;
      const pause = () => new Promise((done) => setTimeout(done, 5));
      const own = /^(title|class|lang|id|href|data-(?:val|wid|zed|abc|mid)|aria-label)$/;
      const read = (): string[] => {
        const outs = section.querySelector(".outs");
        if (outs === null) return [...section.querySelectorAll<HTMLElement>(".out")].map((one) => one.title || (one.textContent as string));
        return [...outs.querySelectorAll<HTMLElement>("button, a, input")].map((one) => [...one.attributes].filter(({ name }) => own.test(name)).map(({ name, value }) => `${name}=${value}`).concat(one instanceof HTMLInputElement && one.value !== "" ? [`value=${one.value}`] : []).sort().join(" "));
      };
      for (const [step, want] of wants.entries()) {
        if (step > 0) { section.querySelector<HTMLElement>(".step")!.click(); await pause(); }
        const now = read();
        if (JSON.stringify(now) !== JSON.stringify(want)) faults.push(`step ${step} the page shows ${JSON.stringify(now)}, want ${JSON.stringify(want)}`);
      }
      const kept = section.querySelector(".still")?.textContent ?? undefined;
      if (kept !== still) faults.push(`the part of the build shows ${kept}, want ${still}`);
      return faults;
    }, { n: one.n, wants: one.wants, still: one.still });
    if (errors.length > seen) faults.push(`ERROR ${errors.slice(seen).join(" / ")}`);
    if ((kind === "legit" || kind === "reads" && faults.length === 0) && warned.has(one.n)) apart.push(`${one.n} WARNED though right, ${one.name}: ${warned.get(one.n)}`);
    if (kind !== "legit" && faults.length > 0 && warned.has(one.n)) apart.push(`${one.n} WARNED ${one.name}: ${warned.get(one.n)}`);
    else if (faults.length > 0 && one.apart !== undefined) apart.push(`${one.n} ${one.apart}: ${faults.at(-1)}`);
    else if (faults.length > 0) wrong.push({ id: String(one.n), what: `${one.name}\n${faults.slice(0, 4).join("\n")}\n${Object.values(one.files).join("\n---\n")}` });
    else if (one.expect === "refuse") apart.push(`${one.n} right though the model wants a refusal: ${one.name}`);
  }
  if (errors.length > 0 && !wrong.some(({ what }) => what.includes("ERROR"))) wrong.push({ id: `p${at}`, what: `ERROR ${errors[0]}` });
  await page.close();
}
await browser.close();
await server.close();
removeSite(name);
const over = [...refused].filter(([n]) => all[n]!.expect === "build");
const rightPages = cases.length - new Set(wrong.map(({ id }) => id)).size;
if (kind === "legit" || kind === "reads") {
  for (const [n, why] of over) {
    refused.delete(n);
    wrong.push({ id: String(n), what: `REFUSED though right: ${all[n]!.name}\n${why}\n${Object.values(all[n]!.files).join("\n---\n")}` });
  }
  for (const [n, why] of refused) if (!all[n]!.name.startsWith("other")) apart.push(`${n} refused, open to argument, ${all[n]!.name}: ${why.slice(0, 160)}`);
}
await finish({ total: all.length, right: rightPages, wrong, refused: listed(refused), notes: [`${[...refused].filter(([n]) => all[n]!.expect === "refuse").length} refused as the model wants, ${over.length} refused where the model wants a page${over.map(([n, why]) => ` | ${n} ${all[n]!.name}: ${why.slice(0, 200)}`).join("")}`, ...apart] });
