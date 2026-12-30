import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { engineOf, type Finding, finish, isDev, loader, serve } from "./shared.ts";

// usage: first.ts <repo> <from> <count>: what a page of the generator shows after a row of clicks. `run.ts` compares two compilers by it.
const [repo, from, count] = process.argv.slice(2) as [string, string, string];
const load = loader(repo);
const [{ build }, { devFiles }, { writeSite, removeSite }] = [await load("src/build/index.ts"), await load("test/helpers/dev-site.ts"), await load("test/helpers/site.ts")];
const folder = mkdtempSync(`${tmpdir()}/first-`);
const browser = await (await engineOf(repo)).launch();
const [wrong, refused, notes]: [Finding[], Finding[], string[]] = [[], [], []];
for (let seed = Number(from); seed < Number(from) + Number(count); seed++) {
  const file = `${folder}/${seed}.tsx`;
  execFileSync("python3", [`${import.meta.dirname}/first-cases.py`, String(seed), "1", file]);
  const name = `first-${seed}-${process.pid}`;
  const root = writeSite(name, { ...devFiles, "src/case.tsx": readFileSync(file, "utf8"), "src/pages/index.tsx": 'import { Main } from "../case.tsx";\nexport default () => <Main />;\n' });
  const id = String(seed);
  const said: string[] = [];
  try {
    const errors = (await build({ root })).diagnostics.filter(({ severity }: any) => severity === "error").map(({ code, message }: any) => `${code} ${message.split("\n")[0]}`);
    if (errors.length > 0) {
      refused.push({ id, what: errors.join(" | ") });
      continue;
    }
    const server = await serve(repo, root);
    const page = await browser.newPage();
    page.on("pageerror", ({ message }: Error) => said.push(`ERR ${message}`));
    page.on("console", (one: any) => { if (one.type() === "error" && !/Failed to load|404/.test(one.text())) said.push(`CON ${one.text().slice(0, 300)}`); });
    try {
      await page.goto(server.url);
      await page.waitForTimeout(isDev ? 600 : 250);
      const read = (): Promise<string> => page.locator("main").first().evaluate((main: any) => {
        const copy = main.cloneNode(true);
        for (const one of copy.querySelectorAll("template")) one.remove();
        for (const one of copy.querySelectorAll("*")) for (const { name } of [...one.attributes]) if (name.startsWith("data-")) one.removeAttribute(name);
        return copy.innerHTML.replace(/\s+/g, " ");
      });
      const press = async (): Promise<void> => {
        const buttons = page.locator("main button:not(.more,.turn,.word)");
        for (let at = 0, all = await buttons.count(); at < all; at++) await buttons.nth(at).dispatchEvent("click");
      };
      said.push(`start ${await read()}`);
      await press();
      said.push(`press ${await read()}`);
      for (const step of ["more", "turn", "word", "turn", "turn", "more"]) {
        await page.locator(`.${step}`).click({ timeout: 5000 });
        await press();
        said.push(`${step} ${await read()}`);
      }
      said.push("end");
    } finally {
      await page.close();
      await server.close();
    }
  } catch (error) {
    said.push(`ERR ${(error as Error).message.slice(0, 600)}`);
  } finally {
    removeSite(name);
  }
  const faults = said.filter((line) => /^(ERR|CON)/.test(line));
  if (faults.length > 0) wrong.push({ id, what: faults.join("\n") });
  notes.push(JSON.stringify([id, said]));
}
await browser.close();
rmSync(folder, { recursive: true });
await finish({ total: Number(count), right: Number(count) - wrong.length - refused.length, wrong, refused, notes });
