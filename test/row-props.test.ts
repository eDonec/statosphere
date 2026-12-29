import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { after, describe, test } from "node:test";
import { build } from "../src/build/index.ts";
import { main } from "../src/cli/main.ts";
import { devFiles } from "./helpers/dev-site.ts";
import { asRow, filesOf, rows, shapeFiles, shapes } from "./helpers/row-props.ts";
import { removeSite, writeSite } from "./helpers/site.ts";

const made: string[] = [];
after(() => made.forEach((name) => void removeSite(name)));

const written = (name: string, files: Record<string, string>): string => {
  made.push(name);
  return writeSite(name, { ...devFiles, ...files });
};

const site = (name: string, row: string, still: string): string => written(name, filesOf(row, still));

const check = async (root: string): Promise<{ code: number; text: string }> => {
  const text: string[] = [];
  const code = await main(["check", "--config", join(root, "stato.config.ts")], { out: (line) => text.push(line), err: (line) => text.push(line) });
  return { code, text: text.join("\n") };
};

describe("a component of a row that its build must read", { concurrency: false }, () => {
  for (const [at, [name, { row, still, html, refused }]] of Object.entries(rows).entries()) {
    describe(name, () => {
      test("compiles without a list near it", async () => {
        const root = site(`row-props-${at}-still`, "{item.text}", still);
        assert.deepEqual((await build({ root })).diagnostics, []);
        assert.match(readFileSync(join(root, "dist", "still", "index.html"), "utf8"), html);
      });

      if (refused === undefined) test("compiles in the row, and the page without the list stays as it was", async () => {
        const root = site(`row-props-${at}-row`, row, still);
        const { ok, diagnostics } = await build({ root });
        assert.deepEqual(diagnostics.map(({ code, message }) => `${code} ${message}`), []);
        assert.equal(ok, true);
        const page = readFileSync(join(root, "dist", "still", "index.html"), "utf8");
        assert.match(page, html);
        assert.doesNotMatch(page, /<script|data-[cporx]=/);
      });

      test("is refused by `stato check` where the build refuses it, and only there", async () => {
        const root = site(`row-props-${at}-check`, row, still);
        const { code, text } = await check(root);
        assert.doesNotMatch(text, /TS\d+/, "the site is sound for TypeScript");
        const built = await build({ root }).then(({ ok }) => ok, () => false);
        assert.equal(code === 0, built, `check printed: ${text}`);
        assert.equal(built, refused === undefined);
        if (refused !== undefined) assert.match(text, refused);
        assert.equal(existsSync(join(root, "dist", "index.html")), built);
      });
    });
  }
});

describe("a live component that returns a static one", { concurrency: false }, () => {
  test("has a template of its own where that may give something other than one element, for `stato check` as for the build", async () => {
    const root = written("row-props-shapes", shapeFiles());
    assert.deepEqual(await check(root), { code: 0, text: "" });
    assert.deepEqual((await build({ root })).diagnostics, []);
    const page = readFileSync(join(root, "dist", "index.html"), "utf8");
    for (const name of shapes) {
      assert.match(page, new RegExp(`<ul class="${name}"><li data-k="a"><template data-c=`), `${name} in a row`);
      assert.match(page, new RegExp(`<div class="${name}"><template data-c=`), `${name} beside the list`);
    }
    assert.match(page, /<div class="Still"><b class="still" data-c=/, "one element that nothing marks is shared");
    const still = readFileSync(join(root, "dist", "still", "index.html"), "utf8");
    assert.match(still, /<main><b>1<\/b><i>2<\/i><b>3<\/b><\/main>/, "that sharing changes no other use");
    assert.doesNotMatch(still, /<script/);
  });

  test("is refused as the row itself, by `stato check`", async () => {
    const root = written("row-props-shapes-row", shapeFiles(asRow));
    const { code, text } = await check(root);
    assert.equal(code, 1);
    for (const name of shapes) assert.match(text, new RegExp(`SS1300[\\s\\S]*is the component \`<${name}>\``));
  });
});

test("a constant over a first value is refused in a row, with the reason", async () => {
  const files = filesOf("<Kept start={item.text} />", "<b>x</b>");
  files["src/components/parts.tsx"] += "\nexport function Kept({ start }: { start: string }) {\n  let first = $state(start);\n  const big = first.toUpperCase();\n  return <b>{big}</b>;\n}\n";
  files["src/components/app.tsx"] = `import { Kept } from "./parts";\n${files["src/components/app.tsx"]}`;
  const { diagnostics } = await build({ root: written("row-props-first", files) });
  assert.deepEqual(diagnostics.map(({ code }) => code), ["SS1105"]);
  assert.match(diagnostics[0]?.message ?? "", /`first` takes its first value in the browser, because the build may write `Kept` in a row or a hidden side/);
  assert.match(diagnostics[0]?.fix ?? "", /const big = \$derived\(first\.toUpperCase\(\)\);/);
});
