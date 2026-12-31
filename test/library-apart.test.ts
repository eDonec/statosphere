import { deepEqual, rejects } from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import { renderPage } from "../dist/library/index.js";
import type { LibraryManifest } from "../src/library/index.ts";
import { buildOk, libraryFiles, loadLibrary } from "./helpers/library.ts";
import { removeSite, writeSite } from "./helpers/site.ts";

type Files = Readonly<Record<string, string>>;
type Page = (props: object) => unknown;

const site = `library-apart-${process.pid}`;
const assets = { assets: "/a/" };

describe("two libraries with a module at the same path", () => {
  const [one, other] = [`${site}-one`, `${site}-other`];
  const card = (text: string): Files => ({
    "src/index.ts": 'export { Page } from "./page";\nexport { Card, Count } from "./card";\n',
    "src/card.tsx": `export const Card = () => <i>${text}</i>;\nexport function Count() { let n = $state(0); return <button type="button" onClick={() => { n += 1; }}>{n}</button>; }\n`,
    "src/page.tsx": 'import { Card, Count } from "./card";\nexport const Page = ({ part: Part = Card }: { part?: () => JSX.Element }) => <html lang="en"><head><title>a</title></head><body><Part /><Count /></body></html>;\n',
  });
  interface Parts {
    Page: Page;
    Card: Page;
    Count: Page;
  }
  let library: LibraryManifest;
  let mine: Parts;
  let foreign: Parts;

  before(async () => {
    const load = async (name: string, own: string): Promise<{ library: LibraryManifest; module: Parts }> => {
      const root = writeSite(name, libraryFiles(card(own), "", own));
      await buildOk(root);
      return loadLibrary<Parts>(root);
    };
    ({ library, module: mine } = await load(one, "@acme/one"));
    foreign = (await load(other, "@acme/other")).module;
  });
  after(() => [one, other].forEach(removeSite));

  for (const part of ["Card", "Count"] as const) {
    it(`refuses \`${part}\` of the other`, () =>
      rejects(renderPage(library, mine.Page, { part: foreign[part] }, assets), /The page holds a component of src\/card\.tsx in the library `@acme\/other`, and the manifest is that of `@acme\/one`/));
  }

  it("refuses a page of the other", () => rejects(renderPage(library, foreign.Page, {}, assets), /in the library `@acme\/other`/));

  it("renders its own", async () => deepEqual((await renderPage(library, mine.Page, { part: mine.Count }, assets)).warnings, []));
});
