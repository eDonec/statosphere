import assert from "node:assert/strict";
import { after, describe, test } from "node:test";
import { styleNamesMeet } from "../src/compiler/css-tables.ts";
import { openEmitter } from "./helpers/emit.ts";
import { styleFiles, styles } from "./helpers/style-order.ts";

const emitters: { close(): void }[] = [];
after(() => {
  for (const emitter of emitters) emitter.close();
});

describe("a style whose entries share a side", () => {
  for (const [at, entry] of styles.entries()) {
    test(`${entry.name} ${entry.alone === true ? "is written entry by entry" : "is written in its order"}`, () => {
      const emitter = openEmitter(`style-order-${at}`, styleFiles([entry]));
      emitters.push(emitter);
      const { diagnostics, client } = emitter.emit("src/pages/index.tsx");
      assert.deepEqual(diagnostics, []);
      assert.equal(client?.code.includes("$style("), entry.alone !== true);
      assert.equal(client?.code.includes("stato:helper/style"), entry.alone !== true);
      const { code } = emitter.part("src/pages/index.tsx", "Part0");
      assert.equal(code.includes("$style("), entry.alone !== true);
      assert.equal(code.includes("stato:helper/style"), entry.alone !== true);
    });
  }
});

test("two names meet when one holds the other, both hold a third, or they may be one side", () => {
  const meets: [string, string][] = [["border", "border-top-color"], ["border-top", "border-color"], ["margin-left", "margin-inline-start"], ["width", "inline-size"], ["max-height", "max-block-size"], ["top", "inset-block"], ["overflow-x", "overflow-inline"], ["-webkit-mask", "mask-image"], ["Margin", "margin-top"], ["all", "color"]];
  const apart: [string, string][] = [["border", "border-radius"], ["border", "border-spacing"], ["margin-left", "margin-right"], ["margin-block-start", "margin-inline-start"], ["overflow", "overflow-wrap"], ["font", "font-palette"], ["--margin", "margin"], ["all", "--color"], ["all", "direction"], ["width", "max-inline-size"], ["constructor", "color"]];
  for (const [one, other, wanted] of [...meets.map((pair) => [...pair, true] as const), ...apart.map((pair) => [...pair, false] as const)]) {
    assert.equal(styleNamesMeet(one, other), wanted, `${one} ${other}`);
    assert.equal(styleNamesMeet(other, one), wanted, `${other} ${one}`);
  }
});

test("a component in a client-list row takes the helper for an element inside it", () => {
  const emitter = openEmitter("style-order-inner", {
    "row.tsx": `export const Row = ({ n }: { n: number }) => <p><b><i style={{ margin: \`\${n}px\`, "margin-top": "3px" }}>{n}</i></b></p>;\n`,
  });
  emitters.push(emitter);
  const { code, diagnostics } = emitter.part("row.tsx", "Row");
  assert.deepEqual(diagnostics, []);
  assert.match(code, /\$style\(/);
  assert.match(code, /from "stato:helper\/style"/);
});

test("a later value is written alone where its type holds only texts that are never empty nor important", () => {
  const page = (size: string): string => `type Size = ${size};
const sizes: Size[] = [${size.replaceAll(" | ", ", ")}];
function Box() {
  let n = $state(0);
  return <button onClick={() => (n = 1 - n)} style={{ margin: "2px", "margin-top": sizes[n] as Size }}>{n}</button>;
}
export default function Page() { return <main><Box /></main>; }
`;
  const emitter = openEmitter("style-order-types", { "set.tsx": page('"9px" | "4px"'), "empty.tsx": page('"9px" | ""'), "important.tsx": page('"9px !important" | "4px"') });
  emitters.push(emitter);
  const isTogether = (path: string): boolean => emitter.emit(path).client?.code.includes("$style(") === true;
  assert.deepEqual(["set.tsx", "empty.tsx", "important.tsx"].map(isTogether), [false, true, true]);
});
