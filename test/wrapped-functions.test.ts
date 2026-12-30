import { deepEqual, match } from "node:assert/strict";
import { after, test } from "node:test";
import { openEmitter } from "./helpers/emit.ts";
import { wrappedAlone, wrappedForms, wrappedPage } from "./helpers/wrapped-functions.ts";

const emitter = openEmitter("wrapped-functions", { "page.tsx": wrappedPage, ...Object.fromEntries(wrappedForms.map((form) => [`${form}.tsx`, wrappedAlone(form)])) });
after(() => emitter.close());

for (const form of wrappedForms) {
  test(`a function around one that follows state is given on beside other state: ${form}`, () => deepEqual(emitter.emit(`${form}.tsx`).diagnostics, []));
}

test("the function around it is a new one at each push and calls the one on the root", () => {
  match(emitter.emit("Text.tsx").client?.code ?? "", /\$push\(\$e\d, \[\(x\) => \$root\.\$given\?\.fn\(x\), k\]\)/);
  deepEqual(emitter.emit("page.tsx").diagnostics, []);
});
