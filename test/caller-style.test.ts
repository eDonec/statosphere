import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { after, describe, test } from "node:test";
import { build } from "../src/build/index.ts";
import { devFiles } from "./helpers/dev-site.ts";
import { removeSite, writeSite } from "./helpers/site.ts";

const type = 'type Props = JSX.IntrinsicElements["div"];\n';
const index = 'import { Page } from "../parts.tsx";\nexport default () => <main><Page /></main>;\n';

const built = async (name: string, parts: string) => {
  const root = writeSite(`caller-style-${name}-${process.pid}`, { ...devFiles, "src/parts.tsx": type + parts, "src/pages/index.tsx": index });
  after(() => removeSite(`caller-style-${name}-${process.pid}`));
  const { diagnostics } = await build({ root, workers: 1 });
  const dist = join(root, "dist");
  const scripts = diagnostics.length > 0 ? [] : readdirSync(dist, { recursive: true, encoding: "utf8" }).filter((file) => file.endsWith(".js"));
  return { diagnostics, script: scripts.map((file) => readFileSync(join(dist, file), "utf8")).join("\n"), html: diagnostics.length > 0 ? "" : readFileSync(join(dist, "index.html"), "utf8") };
};
const own = (style: string): string => `export function Page() {\n  const style = { color: "red" };\n  let w = $state(1);\n  return <div style={{ ${style} }}><button type="button" onClick={() => (w += 1)}>x</button></div>;\n}\n`;

describe("an object of the build spread into a `style` that follows state", () => {
  test("costs the browser nothing where the own properties come after it", async () => {
    const [spread, plain] = [await built("after", own('...style, "--w": w')), await built("plain", own('color: "red", "--w": w'))];
    assert.deepEqual(spread.diagnostics, []);
    assert.equal(spread.html.replace(/\/_stato\/[^"]+/g, ""), plain.html.replace(/\/_stato\/[^"]+/g, ""));
    assert.equal(spread.script.length, plain.script.length);
  });

  test("tells the browser which of the properties before it the caller has", async () => {
    const { diagnostics, html } = await built("before", own('"--w": w, color: w > 1 ? "blue" : "green", ...style'));
    assert.deepEqual(diagnostics, []);
    assert.match(html, /style="--w:1;color:red"/);
    assert.match(html, /data-p="\[false,true\]"/);
  });
});

const box = 'export const Box = ({ style, children }: Props) => <div style={{ ...(style as object | undefined), "--x": 1 }}>{children}</div>;\n';
const live = (jsx: string): string => `${box}export function Page() {\n  let tint = $state("red");\n  return <div><button type="button" onClick={() => (tint = "blue")}>x</button>${jsx}</div>;\n}\n`;

describe("an object that follows state spread into a `style`", () => {
  test("is refused once, with the page that gives it and what to write there", async () => {
    const { diagnostics } = await built("live", live('<Box style={{ color: tint }} /><Box style={{ color: "red" }} />'));
    assert.deepEqual(diagnostics.map(({ code, file }) => [code, file]), [["SS1900", "src/parts.tsx"]]);
    assert.match(diagnostics[0]?.message ?? "", /^A spread in `style` of an object that follows state is not supported\.\nThe browser would not know the names of its properties\. The prop `style` follows state, because `<Box style=\{…\}>` in src\/parts\.tsx:5:\d+ passes it\.$/);
    assert.match(diagnostics[0]?.fix ?? "", /^Set what follows state as a custom property on an element around it, `<div style=\{\{ "--tint": tint \}\}>`, and give an object that reads it: `style=\{\{ color: "var\(--tint\)" \}\}`\./);
  });

  test("is not needed with the fix that the error gives", async () => {
    const { diagnostics } = await built("advice", live('<div style={{ "--tint": tint }}><Box style={{ color: "var(--tint)" }} /></div>'));
    assert.deepEqual(diagnostics, []);
  });
});
