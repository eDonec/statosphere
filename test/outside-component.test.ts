import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { after, test } from "node:test";
import { build } from "../src/build/index.ts";
import { devFiles } from "./helpers/dev-site.ts";
import { removeSite, writeSite } from "./helpers/site.ts";

const site = "outside-component";
after(() => removeSite(site));

const cases: readonly (readonly [string, string])[] = [
  ["<p {...more} class={undefined}>{n}<b>x</b></p>", '<p id="a">1<b>x</b></p>'],
  ["<p {...more} class={false} style={undefined}><b>x</b>{n}</p>", '<p id="a"><b>x</b>1</p>'],
  ['<p {...more} class={["on", n > 1 && "off"]} style={{ width: undefined, color: "red" }}>{none}<b>x</b></p>', '<p id="a" class="on" style="color:red"><b>x</b></p>'],
  ['<a {...more} href={"https://a.example/" + n}>{n}<b>x</b>{n}</a>', '<a id="a" href="https://a.example/1">1<b>x</b>1</a>'],
  ['<a {...more} href={"https://a.example/" + n} class={undefined} title="t">x</a>', '<a id="a" href="https://a.example/1" title="t">x</a>'],
  ['<img {...more} src={"https://a.example/" + n} alt="" />', '<img id="a" src="https://a.example/1" alt="">'],
  ['<p {...more} hidden="until-found">{none}<b>x</b></p>', '<p id="a" hidden="until-found"><b>x</b></p>'],
];

test("a spread with attributes after it, and a text between elements, are written the same in a constant, a helper and a component", async () => {
  const constants = cases.map(([jsx], index) => `const c${index} = ${jsx};`).join("\n");
  const helpers = cases.map(([jsx], index) => `const make${index} = (n: number) => ${jsx};`).join("\n");
  const components = cases.map(([jsx], index) => `function Part${index}({ n }: { n: number }) {\n  return ${jsx};\n}`).join("\n");
  const shown = cases.map((_, index) => `<li>{c${index}}</li><li>{make${index}(1)}</li><li><Part${index} n={1} /></li>`).join("");
  const root = writeSite(site, {
    ...devFiles,
    "src/pages/index.tsx": `const more = { id: "a" };\nconst n: number = 1;\nconst none: string | undefined = undefined;\n${constants}\n${helpers}\n${components}\nexport default function Page() {\n  return <ul>${shown}</ul>;\n}\n`,
  });
  const { ok, diagnostics } = await build({ root });
  assert.deepEqual(diagnostics, []);
  assert.equal(ok, true);
  const html = readFileSync(join(root, "dist", "index.html"), "utf8");
  assert.deepEqual(/<ul>([\s\S]*)<\/ul>/.exec(html)?.[1]?.match(/<li>[\s\S]*?<\/li>/g), cases.flatMap(([, expected]) => [expected, expected, expected].map((one) => `<li>${one}</li>`)));
});
