import { equal } from "node:assert/strict";
import { after, describe, it } from "node:test";
import { openDev } from "./helpers/dev.ts";
import { devFiles } from "./helpers/dev-site.ts";
import { removeSite, writeSite } from "./helpers/site.ts";

const site = `dev-modules-${process.pid}`;
const page = (imports: string, shown: string): string => `${imports}export default () => <main id="seen">{${shown}}</main>;\n`;
const files = {
  ...devFiles,
  "src/list.ts": 'export const list = ["a"];\nexport const count = { pages: 0 };\n',
  "src/more.ts": 'export const more = (): string => "b";\n',
  "src/fill.ts": 'import { list } from "./list.ts";\nimport { more } from "./more.ts";\nlist.push(more());\nexport const size = list.length;\n',
  "src/pages/index.tsx": page('import { size } from "../fill.ts";\nimport { list } from "../list.ts";\n', 'size + ":" + list.join()'),
  "src/both.ts": 'export const one = ["a"];\nexport const two = ["a"];\n',
  "src/one.ts": 'import { one } from "./both.ts";\none.push("b");\nexport {};\n',
  "src/two.ts": 'import { two } from "./both.ts";\ntwo.push("b");\nexport {};\n',
  "src/pages/both.tsx": page('import "../one.ts";\nimport "../two.ts";\nimport { one, two } from "../both.ts";\n', 'one.join() + "|" + two.join()'),
  "src/pages/count.tsx": page('import { count } from "../list.ts";\n', "(count.pages += 1)"),
  "src/pages/other.tsx": page("", '"one"'),
};

describe("the modules of dev after an edit", () => {
  after(() => removeSite(site));

  const opened = async (run: (project: Awaited<ReturnType<typeof openDev>>, shown: (path: string) => Promise<string | undefined>) => Promise<void>): Promise<void> => {
    const project = await openDev(writeSite(site, files));
    try {
      await run(project, async (path) => /id="?seen"?>([^<]*)</.exec(await (await fetch(new URL(path, project.url))).text())?.[1]);
    } finally {
      await project.close();
    }
  };

  it("start from the values that they declare, where one that runs again had changed them", () =>
    opened(async (project, shown) => {
      equal(await shown("/"), "2:a,b");
      await project.after(() => project.edit("src/fill.ts", "list.push(more());", 'list.push(more(), "c");'));
      equal(await shown("/"), "3:a,b,c");
      await project.after(() => project.edit("src/more.ts", '"b"', '"d"'));
      equal(await shown("/"), "3:a,d,c");
      await project.after(() => project.edit("src/fill.ts", 'list.push(more(), "c");\n', ""));
      equal(await shown("/"), "1:a");
      await project.after(() => project.edit("src/fill.ts", "export const size", 'list.push("e");\nexport const size'));
      equal(await shown("/"), "2:a,e");
      await project.after(() => project.edit("src/fill.ts", 'list.push("e");', 'list.push("f");'));
      equal(await shown("/"), "2:a,f");
    }));

  it("start from the values that they declare, where two of them change two values of one module", () =>
    opened(async (project, shown) => {
      const edited = async (path: string, from: string, to: string): Promise<unknown> => project.after(() => project.edit(path, from, to));
      equal(await shown("/both/"), "a,b|a,b");
      await edited("src/one.ts", 'one.push("b")', 'one.push("c")');
      equal(await shown("/both/"), "a,c|a,b");
      await edited("src/two.ts", 'two.push("b")', 'two.push("d")');
      equal(await shown("/both/"), "a,c|a,d");
      await edited("src/one.ts", 'one.push("c");\n', "");
      equal(await shown("/both/"), "a|a,d");
      await edited("src/two.ts", 'two.push("d");\n', "");
      equal(await shown("/both/"), "a|a");
    }));

  it("start from what they declare where one that runs again calls what another left behind", async () => {
    const project = await openDev(writeSite(site, {
      ...devFiles,
      "src/hub.ts": "const calls: (() => void)[] = [];\nexport const on = (call: () => void): number => calls.push(call);\nexport const fire = (): void => calls.forEach((call) => call());\n",
      "src/mine.ts": 'import { on } from "./hub.ts";\nexport const mine: string[] = [];\non(() => mine.push("x"));\n',
      "src/start.ts": 'import { fire } from "./hub.ts";\nexport const run = fire;\nexport const word = "one";\n',
      "src/pages/index.tsx": page('import { mine } from "../mine.ts";\nimport { word } from "../start.ts";\n', 'word + mine.join()'),
    }));
    const shown = async (): Promise<string | undefined> => /id="?seen"?>([^<]*)</.exec(await (await fetch(project.url)).text())?.[1];
    try {
      equal(await shown(), "one");
      await project.after(() => project.edit("src/start.ts", "export const run = fire;", "fire();"));
      equal(await shown(), "onex");
      await project.after(() => project.edit("src/start.ts", '"one"', '"two"'));
      equal(await shown(), "twox");
    } finally {
      await project.close();
    }
  });

  it("keep what the pages changed, where no such module runs again", () =>
    opened(async (project, shown) => {
      equal(await shown("/"), "2:a,b");
      equal(await shown("/count/"), "1");
      equal(await shown("/count/"), "2");
      await project.after(() => project.edit("src/pages/other.tsx", '"one"', '"two"'));
      equal(await shown("/other/"), "two");
      equal(await shown("/count/"), "3");
      await project.after(() => project.edit("src/pages/count.tsx", "count.pages += 1", "count.pages += 10"));
      equal(await shown("/count/"), "13");
      await project.after(() => project.edit("src/pages/index.tsx", 'size + ":"', 'size + "/"'));
      equal(await shown("/"), "2/a,b");
      equal(await shown("/count/"), "23");
    }));
});
