import { doesNotMatch, equal } from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { after, it } from "node:test";
import { buildOk, libraryFiles } from "./helpers/library.ts";
import { removeSite, writeSite } from "./helpers/site.ts";

it("a script of a library leaves out the call of $context beside a function that it uses", async () => {
  const site = `library-contexts-${process.pid}`;
  after(() => removeSite(site));
  const root = writeSite(site, libraryFiles({
    "src/index.ts": 'export { Page } from "./page";\n',
    "src/plain.ts": 'export const Names = $context<{ names: string[] }>({ names: ["a"] });\nexport const percent = (share: number): string => `${share * 100}%`;\n',
    "src/page.tsx": `import { percent } from "./plain";
export function Share() {
  let share = $state(0.5);
  return <button type="button" onClick={() => (share = 1)}>{percent(share)}</button>;
}
export const Page = () => <html lang="en"><head><title>a</title></head><body><Share /></body></html>;
`,
  }));
  await buildOk(root);
  const scripts = readdirSync(`${root}/dist`, { recursive: true, encoding: "utf8" }).filter((file) => file.endsWith(".js") && file.includes("_stato")).map((file) => readFileSync(`${root}/dist/${file}`, "utf8"));
  equal(scripts.some((code) => code.includes("*100")), true);
  for (const code of scripts) doesNotMatch(code, /\$context|names:\["a"\]/);
});
