import assert from "node:assert/strict";
import { test } from "node:test";
import { breachesOf, guideOf } from "../evals/agents/audit.ts";

const bash = (command: string) => ({ name: "Bash", input: { command } });
const breaches = (command: string): number => breachesOf(bash(command), "/work/statosphere").length;

test("compiled code is a breach and the public types are not", () => {
  const dist = "node_modules/statosphere/dist";
  for (const command of [
    `cat ${dist}/cli/commands/preview.js`,
    `grep -rn assets ${dist}/library`,
    `cat ${dist}/library/index.d.ts ${dist}/library/render.js`,
    "cd site/node_modules/statosphere && sed -n 1,40p dist/library/render.js",
  ]) assert.equal(breaches(command), 1, command);
  for (const command of [
    `cat ${dist}/library/index.d.ts`,
    `cat "${dist}/mount/index.d.ts" | head -40`,
    `grep -rn assets ${dist}/library --include=*.d.ts`,
    `grep -n assets ${dist}/library/*.d.ts`,
    `ls ${dist}/library`,
    `node --import ./${dist}/test/register.js src/try.ts`,
    `node ${dist}/cli/main.js look visits.ts`,
    "cd site && cat dist/index.html",
  ]) assert.equal(breaches(command), 0, command);
  assert.equal(breachesOf({ name: "Read", input: { file_path: `/a/${dist}/library/index.d.ts` } }, "/work/statosphere").length, 0);
  assert.equal(breachesOf({ name: "Read", input: { file_path: `/a/${dist}/library/render.js` } }, "/work/statosphere").length, 1);
});

test("the topics an agent read are found in each way to read them", () => {
  assert.deepEqual(guideOf(bash("npx statosphere guide")), ["overview"]);
  assert.deepEqual(guideOf(bash("npx statosphere guide lists; npx stato guide SS1102 | head")), ["lists", "ss1102"]);
  assert.deepEqual(guideOf(bash("for t in state events shared; do npx statosphere guide $t; done")), ["state", "events", "shared"]);
  assert.deepEqual(guideOf(bash("cd node_modules/statosphere/docs/guide && cat pages.md errors/ss1301.md")), ["pages", "ss1301"]);
  assert.deepEqual(guideOf({ name: "Read", input: { file_path: "/a/node_modules/statosphere/docs/guide/library.md" } }), ["library"]);
  assert.deepEqual(guideOf(bash("cat node_modules/statosphere/docs/guide/*.md")), ["every topic"]);
  assert.deepEqual(guideOf(bash("cat README.md")), []);
});
