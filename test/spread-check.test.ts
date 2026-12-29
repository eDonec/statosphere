import assert from "node:assert/strict";
import { join } from "node:path";
import { after, describe, test } from "node:test";
import { main } from "../src/cli/main.ts";
import { devFiles } from "./helpers/dev-site.ts";
import { removeSite, writeSite } from "./helpers/site.ts";

const box = (attributes: string, before = "", inside = ""): string =>
  `${before}export function Box() {\n  let t = $state("a");\n  ${inside}\n  return <div><button onClick={() => (t = "b")}>b</button><p ${attributes}>x</p></div>;\n}\nexport default function Page() {\n  return <main><Box /></main>;\n}\n`;
const optional = 'const given: { title?: string } = { title: "a" };\n';

const cases: readonly (readonly [string, string, boolean])[] = [
  ["an object in place, before the attribute", box('{...{ title: "a" }} title={t}'), true],
  ["a constant before the attribute", box("{...given} title={t}", optional), true],
  ["a constant of the module after the attribute", box("title={t} {...given}", optional), false],
  ["a constant of the component after the attribute", box("title={t} {...given}", "", optional), false],
  ["a constant that writes the name in another case", box("title={t} {...given}", 'const given: Record<string, string> = { TITLE: "a" };\n'), false],
  ["a constant without the name after the attribute", box("title={t} {...given}", 'const given: { title?: string; lang?: string } = { lang: "en" };\n'), true],
];

describe("an attribute bound to state beside a spread of", () => {
  const names = cases.map((_, index) => `spread-check-${index}`);
  after(() => names.forEach(removeSite));
  cases.forEach(([name, source, accepted], index) => {
    test(`${name}: \`check\` and \`build\` ${accepted ? "accept" : "refuse"} it`, async () => {
      const root = writeSite(names[index] as string, { ...devFiles, "src/pages/index.tsx": source });
      for (const command of ["check", "build"]) {
        const err: string[] = [];
        const code = await main([command, "--config", join(root, "stato.config.ts")], { out: () => undefined, err: (line) => err.push(line) });
        assert.equal(code, accepted ? 0 : 1, `${command}: ${err.join("\n")}`);
        if (!accepted) assert.match(err.join("\n"), /SS1900[\s\S]*A spread that holds `title`, which the element binds to state before it[\s\S]*Write the attribute after the spread/);
      }
    });
  });
});
