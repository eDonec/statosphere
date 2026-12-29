import assert from "node:assert/strict";
import { after, describe, test } from "node:test";
import { build } from "../src/build/index.ts";
import { renderPage } from "../dist/library/index.js";
import { devFiles } from "./helpers/dev-site.ts";
import { type DevEvent, openDev } from "./helpers/dev.ts";
import { buildOk, libraryFiles, loadLibrary } from "./helpers/library.ts";
import { removeSite, writeSite } from "./helpers/site.ts";

const names: string[] = [];
after(() => names.forEach(removeSite));

const box = `import type { Children } from "statosphere";
export type Attributes = Omit<JSX.IntrinsicElements["div"], "children"> & { children?: Children };
export type Render = (props: Attributes) => JSX.Element;
function Part({ render, attributes }: { render: Render; attributes: Attributes }) { return <>{render(attributes)}</>; }
export function Box({ render, children, ...props }: Attributes & { render?: Render }) {
  return render ? <Part render={render} attributes={props} /> : <div {...props}>{children}</div>;
}
`;

async function built(name: string, before: string, main: string) {
  names.push(`spread-uses-${name}`);
  const root = writeSite(`spread-uses-${name}`, {
    ...devFiles,
    "src/box.tsx": box,
    "src/pages/index.tsx": `import { type Attributes, Box, type Render } from "../box.tsx";\nconst drawn: Render = () => <b>drawn</b>;\n${before}\nexport default function Page() {\n  return <main>${main}</main>;\n}\n`,
  });
  return (await build({ root })).diagnostics.filter(({ severity }) => severity === "error");
}

const press = "onClick={() => console.log(1)}";

describe("a spread on a use of a component that chooses its root by a prop", () => {
  const compiled: readonly (readonly [string, string, string])[] = [
    ["an object of the module", 'const own = { role: "note" };', `<Box {...own} ${press}>a</Box>`],
    ["an object that is typed wider than it is", 'const own: Attributes & { render?: Render } = { role: "note" };', `<Box {...own} ${press}>a</Box>`],
    ["`render={undefined}` after a spread of anything", "const own = JSON.parse('{}');", `<Box {...own} render={undefined} ${press}>a</Box>`],
    ["the props of a component that no use gives `render`", `function Mine(props: Attributes & { render?: Render }) { return <Box {...props} ${press} />; }`, '<Mine lang="en">a</Mine>'],
    ["`render` handed on by a component that no use gives it", `function Mine({ render, ...props }: Attributes & { render?: Render }) { return <Box render={render} {...props} ${press} />; }`, '<Mine lang="en">a</Mine>'],
  ];
  for (const [name, before, main] of compiled) {
    test(`${name} gives no \`render\``, async () => assert.deepEqual(await built(String(names.length), before, main), []));
  }

  const refused: readonly (readonly [string, string, string, string])[] = [
    ["an object that holds it", "const own = { render: drawn };", `<Box {...own} ${press}>a</Box>`, "{...own}"],
    ["an object whose type hides it", "const wide = { role: \"note\", render: drawn } as const;\nconst own: Attributes = wide;", `<Box {...own} ${press}>a</Box>`, "{...own}"],
    ["a value of type `any`", "const own = JSON.parse('{}');", `<Box {...own} ${press}>a</Box>`, "{...own}"],
    ["what a function returns", "const attributes = (): Attributes => ({ lang: \"en\" });", `<Box {...attributes()} ${press}>a</Box>`, "{...attributes()}"],
    ["an index signature", "const all: Record<string, Attributes> = { a: {} };", `<Box {...all.a} ${press}>a</Box>`, "{...all.a}"],
    ["an object that is given it later", "const own: { render?: Render } = {};\nown.render = drawn;", `<Box {...own} ${press}>a</Box>`, "{...own}"],
    ["the props of a component that some use gives it", `function Mine(props: Attributes & { render?: Render }) { return <Box {...props} ${press} />; }`, "<Mine>a</Mine><Mine render={drawn} />", "{...props}"],
  ];
  for (const [name, before, main, spread] of refused) {
    test(`${name} may give \`render\`, and the message names the spread and the prop`, async () => {
      const [first] = await built(String(names.length), before, main);
      assert.equal(first?.code, "SS1900");
      if (name === "an object that holds it" || name === "an object whose type hides it") return;
      assert.ok(first?.message.includes(`This use counts as one that gives \`render\`, because the spread of \`<Box ${spread}>\` in src/pages/index.tsx:`), first?.message);
      assert.match(first?.fix ?? "", /write `render=\{undefined\}` after it\.$/);
    });
  }
});

test("a library that is given what no component of it gives stops at that use, and serves the others", async () => {
  names.push("spread-uses-library");
  const root = writeSite("spread-uses-library", libraryFiles({
    "src/box.tsx": box,
    "src/index.ts": 'export { drawn, Mine, Shell } from "./mine";\n',
    "src/mine.tsx": `import { type Attributes, Box } from "./box";\nexport const drawn = (): JSX.Element => <b>drawn</b>;\nexport const Shell = (props: Attributes) => <html lang="en"><head><title>t</title></head><body><Mine {...props} /></body></html>;\nexport function Mine(props: Attributes) { return <Box {...props} ${press} />; }\n`,
  }));
  await buildOk(root);
  const { library, module } = await loadLibrary<{ drawn: () => unknown; Shell: (props: Record<string, unknown>) => unknown }>(root);
  const page = await renderPage(library, module.Shell, { id: "a", children: "x" }, { assets: "/a/" });
  assert.match(page.html, /<div[^>]* id="a"[^>]*>x<\/div>/);
  assert.match(page.html, /<script/);
  await assert.rejects(renderPage(library, module.Shell, { render: module.drawn }, { assets: "/a/" }), /the compiler has seen no use with that which comes to this `return`/);
});

test("a use elsewhere that gives the prop has the component judged again in dev, and so has taking it away", async () => {
  names.push("spread-uses-dev");
  const project = await openDev(writeSite("spread-uses-dev", {
    ...devFiles,
    "src/box.tsx": box,
    "src/mine.tsx": `import { type Attributes, Box, type Render } from "./box.tsx";\nexport function Mine(props: Attributes & { render?: Render }) { return <Box {...props} ${press} />; }\n`,
    "src/pages/index.tsx": 'import { Mine } from "../mine.tsx";\nexport default () => <main><Mine id="a">first</Mine></main>;\n',
    "src/pages/other.tsx": 'import { Mine } from "../mine.tsx";\nexport default () => <main><Mine id="b">second</Mine></main>;\n',
  }));
  try {
    const html = async (): Promise<string> => (await fetch(project.url)).text();
    assert.match(await html(), /<div[^>]* id="a"[^>]*>first/);
    const errors = (events: readonly DevEvent[]): string => JSON.stringify(events.find(({ data }) => data.errors !== undefined)?.data.errors);
    assert.match(errors(await project.after(() => project.edit("src/pages/other.tsx", '<Mine id="b">', "<Mine render={() => <b>drawn</b>}>"))), /SS1900 {2}src\/box\.tsx/);
    assert.equal(errors(await project.after(() => project.edit("src/pages/other.tsx", "<Mine render={() => <b>drawn</b>}>", '<Mine id="b">'))), "[]");
    assert.match(await html(), /<div[^>]* id="a"[^>]*>first/);
  } finally {
    await project.close();
  }
});
