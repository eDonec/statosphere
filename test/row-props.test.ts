import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { after, describe, test } from "node:test";
import { build } from "../src/build/index.ts";
import { main } from "../src/cli/main.ts";
import { devFiles } from "./helpers/dev-site.ts";
import { filesOf, rows } from "./helpers/row-props.ts";
import { removeSite, writeSite } from "./helpers/site.ts";

const todo = "waits for feat/library-roots";
const made: string[] = [];
after(() => made.forEach((name) => void removeSite(name)));

const site = (name: string, row: string, still: string): string => {
  made.push(name);
  return writeSite(name, { ...devFiles, ...filesOf(row, still) });
};

const check = async (root: string): Promise<{ code: number; text: string }> => {
  const text: string[] = [];
  const code = await main(["check", "--config", join(root, "stato.config.ts")], { out: (line) => text.push(line), err: (line) => text.push(line) });
  return { code, text: text.join("\n") };
};

describe("a component of a row that its build must read", { concurrency: false }, () => {
  for (const [at, [name, { row, still, html }]] of Object.entries(rows).entries()) {
    describe(name, () => {
      test("compiles without a list near it", async () => {
        const root = site(`row-props-${at}-still`, "{item.text}", still);
        assert.deepEqual((await build({ root })).diagnostics, []);
        assert.match(readFileSync(join(root, "dist", "still", "index.html"), "utf8"), html);
      });

      test("compiles in the row, and the page without the list stays as it was", { todo }, async () => {
        const root = site(`row-props-${at}-row`, row, still);
        const { ok, diagnostics } = await build({ root });
        assert.deepEqual(diagnostics.map(({ code, message }) => `${code} ${message}`), []);
        assert.equal(ok, true);
        const page = readFileSync(join(root, "dist", "still", "index.html"), "utf8");
        assert.match(page, html);
        assert.doesNotMatch(page, /<script|data-[cporx]=/);
      });

      test("is refused by `stato check` where the build refuses it, and only there", { todo }, async () => {
        const root = site(`row-props-${at}-check`, row, still);
        const { code, text } = await check(root);
        assert.doesNotMatch(text, /TS\d+/, "the site is sound for TypeScript");
        const built = await build({ root }).then(({ ok }) => ok, () => false);
        assert.equal(code === 0, built, `check printed: ${text}`);
        assert.equal(existsSync(join(root, "dist", "index.html")), built);
      });
    });
  }
});
