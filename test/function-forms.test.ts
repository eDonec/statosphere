import { deepEqual, equal, match } from "node:assert/strict";
import { describe, it } from "node:test";
import { build } from "../src/build/index.ts";
import { devFiles } from "./helpers/dev-site.ts";
import { filesOf, forms, handlerFiles, handlers, optional, optionalFiles, placeFiles, places } from "./helpers/function-forms.ts";
import { removeSite, writeSite } from "./helpers/site.ts";

const codesOf = async (name: string, files: Record<string, string>) => {
  const site = `function-forms-${name}`;
  try {
    const { diagnostics } = await build({ root: writeSite(site, { ...devFiles, ...files }) });
    return diagnostics;
  } finally {
    removeSite(site);
  }
};

describe("a function that the browser calls, in every form it is given in", () => {
  for (const prop of ["textOf", "onText"] as const) {
    for (const [index, form] of forms.entries()) {
      it(`${form.name}, as \`${prop}\`, ${form.refused === undefined ? "builds" : "is refused where it is given"}`, async () => {
        const found = await codesOf(`${prop}-${index}`, filesOf(form, prop));
        deepEqual([...new Set(found.map(({ code, file }) => `${code} ${file}`))], form.refused === undefined ? [] : [`${prop === "textOf" ? (form.pushed ?? form.refused) : form.refused} src/pages/index.tsx`]);
        for (const { code, message, fix } of found) {
          if (code !== "SS1134") match(message, new RegExp(`given to \`<\\w+>\` as \`${prop}\``));
          if (code === "SS1131") match(fix ?? "", new RegExp(`${prop}=\\{\\(value\\) => `));
        }
      });
    }
  }
  for (const [index, { name, page, message }] of handlers.entries()) {
    it(`a handler, ${name}, ${message === undefined ? "builds" : "is refused"}`, async () => {
      const found = await codesOf(`handler-${index}`, handlerFiles(page));
      deepEqual(found.map(({ code, file }) => `${code} ${file}`), message === undefined ? [] : ["SS2022 src/pages/index.tsx"]);
      if (message !== undefined) equal(found[0]?.message.split("\n")[0], message);
    });
  }
  for (const [index, { name, page, refused, fix }] of optional.entries()) {
    it(`${name} ${refused === undefined ? "builds" : "is refused at the use that gives it"}`, async () => {
      const files = optionalFiles(page);
      const found = await codesOf(`optional-${index}`, files);
      deepEqual(found.map(({ code, file, start }) => `${code} ${file} ${(files[file] ?? "").slice(start).split(/\s/)[0]}`), refused === undefined ? [] : [`SS2026 src/pages/index.tsx ${refused}`]);
      if (fix !== undefined) match(found[0]?.fix ?? "", fix);
    });
  }
  for (const [index, { name, page, refused }] of places.entries()) {
    it(`${name} ${refused === undefined ? "builds" : "is refused"}`, async () => {
      deepEqual((await codesOf(`place-${index}`, placeFiles(page))).map(({ code }) => code), refused === undefined ? [] : [refused]);
    });
  }
});
