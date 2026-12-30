import { deepEqual, doesNotMatch, equal, match } from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { describe, it } from "node:test";
import { build } from "../src/build/index.ts";
import { devFiles } from "./helpers/dev-site.ts";
import { removeSite, writeSite } from "./helpers/site.ts";

const button = 'function Button({ label, title }: { label: string; title?: string }) { return <button type="button" title={title}>{label}</button>; }\n';
const sides = {
  "? :": '<Button label={saving ? "Saving" : text} title={text} />',
  "&&": "<Button label={(saving && text) || \"none\"} title={text} />",
  "||": "<Button label={(saving ? \"Saving\" : \"\") || text} title={text} />",
  "??": "<Button label={(saving ? \"Saving\" : undefined) ?? text} title={text} />",
  "a rest": '<Button label={saving ? "Saving" : text} title={text} {...rest} />',
};

describe("a prop that no use gives state, on a side of a choice that state makes", () => {
  for (const [index, [name, use]] of Object.entries(sides).entries()) {
    it(`stays what the build wrote, with ${name}`, async () => {
      const site = `fixed-sides-${index}`;
      const root = writeSite(site, {
        ...devFiles,
        "src/pages/index.tsx": `${button}function Save({ text, saving, ...rest }: { text: string; saving: boolean; lang?: string }) { void rest; return ${use}; }
function Demo() { let n = $state(1); return <p><b onClick={() => (n += 1)}>x</b><Save text="Keep" saving={n % 2 === 1} /></p>; }
export default () => <main><Demo /></main>;
`,
      });
      try {
        deepEqual((await build({ root })).diagnostics, []);
        const html = readFileSync(`${root}/dist/index.html`, "utf8");
        match(html, /<button [^>]*title="Keep"[^>]*>/);
        const scripts = readdirSync(`${root}/dist/_stato`).map((file) => readFileSync(`${root}/dist/_stato/${file}`, "utf8")).join("\n");
        doesNotMatch(scripts, /\.title=|"title"/);
        equal(html.includes("data-enhanced"), false);
      } finally {
        removeSite(site);
      }
    });
  }
});
