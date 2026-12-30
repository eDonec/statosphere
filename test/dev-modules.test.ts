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
