import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { after, describe, test } from "node:test";
import { build } from "../src/build/index.ts";
import { main } from "../src/cli/main.ts";
import { devFiles } from "./helpers/dev-site.ts";
import { asRow, chosenAway, chosenFiles, chosenRows, filesOf, givenBeside, handedElsewhere, testedFiles, testedNames, handedFiles, returned, returnedFiles, rowOfChosen, rows, shapeFiles, shapes } from "./helpers/row-props.ts";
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
  assert.match(diagnostics[0]?.message ?? "", /Such a value is not followed on its own in `Kept`, because of `<Kept start=\{…\}>` in .*, which stands in a row that the browser makes: the build may have no `first` there/);
  assert.match(diagnostics[0]?.fix ?? "", /const big = \$derived\(first\.toUpperCase\(\)\);/);
});

describe("a live component around a static one that chooses what it gives", { concurrency: false }, () => {
  const wrappers = `import type { Children } from "statosphere";
export const Maybe = ({ show, children }: { show?: boolean; children?: Children }) => (show ? <div>{children}</div> : null);
export const Early = ({ off, children }: { off?: boolean; children?: Children }) => {
  if (off) return null;
  return <div>{children}</div>;
};
export const Guard = ({ show, children }: { show?: boolean; children?: Children }) => show && <div>{children}</div>;
export const Inside = ({ show, children }: { show?: boolean; children?: Children }) => <>{show ? <div>{children}</div> : null}</>;
export const Handed = ({ show, children }: { show?: boolean; children?: Children }) => <Maybe show={show}>{children}</Maybe>;
export const Tree = ({ depth, children }: { depth: number; children?: Children }) => (depth > 0 ? <Tree depth={depth - 1}>{children}</Tree> : <div>{children}</div>);
export const Else = ({ children }: { children?: Children }) => children ?? <span>empty</span>;
`;
  const uses: Readonly<Record<string, [html: string, isOne: boolean]>> = {
    Shown: ["<Maybe show>{label}</Maybe>", true],
    Unknown: ['<Maybe show={label !== "y"}>{label}</Maybe>', false],
    Hidden: ["<Maybe>{label}</Maybe>", false],
    NotOff: ["<Early>{label}</Early>", true],
    Off: ["<Early off>{label}</Early>", false],
    Guarded: ["<Guard show>{label}</Guard>", true],
    Unguarded: ["<Guard show={false}>{label}</Guard>", false],
    InAFragment: ["<Inside show>{label}</Inside>", true],
    HandedOn: ["<Handed show>{label}</Handed>", true],
    HandedNone: ["<Handed>{label}</Handed>", false],
    Recursive: ["<Tree depth={2}>{label}</Tree>", true],
    Given: ["<Else><b>x</b></Else>", true],
    Fallback: ["<Else />", true],
  };
  const files = (row: (name: string) => string): Record<string, string> => ({
    "src/components/wrappers.tsx": wrappers,
    "src/components/parts.tsx": `import { Early, Else, Guard, Handed, Inside, Maybe, Tree } from "./wrappers";\n${Object.entries(uses).map(([name, [html]]) => `export function ${name}({ label }: { label: string }) {\n  $effect(() => void (document.title = label));\n  return ${html};\n}`).join("\n")}\n`,
    "src/pages/index.tsx": `import { ${Object.keys(uses).join(", ")} } from "../components/parts";\nfunction App() {\n  let items = $state([{ id: "a", text: "one" }]);\n  return <section><button type="button" onClick={() => (items = [...items, { id: "b", text: "two" }])}>x</button>${Object.keys(uses).map((name) => `<div class="${name}"><${name} label="x" /></div>${row(name)}`).join("")}</section>;\n}\nexport default () => <main><App /></main>;\n`,
  });

  test("shares its element where the use says which, and has a template where it does not", async () => {
    const root = written("row-props-chosen", files(() => ""));
    assert.deepEqual(await check(root), { code: 0, text: "" });
    assert.deepEqual((await build({ root })).diagnostics, []);
    const page = readFileSync(join(root, "dist", "index.html"), "utf8");
    for (const [name, [, isOne]] of Object.entries(uses)) assert.equal(new RegExp(`<div class="${name}"><template data-c=`).test(page), !isOne, name);
  });

  test("may be the row itself where its element is sure", async () => {
    const root = written("row-props-chosen-row", files((name) => (uses[name]?.[1] === true ? `<div>{items.map((item) => <${name} key={item.id} label={item.text} />)}</div>` : "")));
    assert.deepEqual(await check(root), { code: 0, text: "" });
    assert.deepEqual((await build({ root })).diagnostics, []);
  });
});

test("a component that only returns the one that reads the prop hands on that a new row has no value yet", async () => {
  const root = written("row-props-returned", returnedFiles);
  assert.deepEqual(await check(root), { code: 0, text: "" });
  assert.deepEqual((await build({ root })).diagnostics, []);
  const page = readFileSync(join(root, "dist", "index.html"), "utf8");
  for (const name of returned) {
    const list = new RegExp(`<ul class="${name}">.*?</ul>`).exec(page)?.[0] ?? "";
    assert.equal(list.includes('value="ONE"'), name !== "Side", name);
    assert.match(list, /<template data-t="[^"]*"><li.* data-p-\w+="\[null\]"/, `${name}: the row to come waits for its value`);
  }
});

describe("a row whose component returns several elements only where it is given a prop", { concurrency: false }, () => {
  for (const [name, beside] of [["and no use gives it", ""], ["and another use gives it", givenBeside]] as const) {
    test(`builds where the row gives none, ${name}`, async () => {
      const root = written("row-props-chosen-sides", chosenFiles(chosenRows.map(rowOfChosen), beside));
      assert.deepEqual(await check(root), { code: 0, text: "" });
      assert.deepEqual((await build({ root })).diagnostics, []);
      const page = readFileSync(join(root, "dist", "index.html"), "utf8");
      for (const row of chosenRows) assert.match(page, new RegExp(`<ul class="list\\d"><li id="${row}-a"`), row);
    });
  }

  test("may have a `load` there", async () => {
    const root = written("row-props-chosen-load", chosenFiles([], '<Clicked id="u" load="visible">u</Clicked>'));
    assert.deepEqual((await build({ root })).diagnostics, []);
  });

  test("is refused a `load` where the page has several for it", async () => {
    const { diagnostics } = await build({ root: written("row-props-chosen-load-away", chosenFiles([], '<Clicked id="u" render={<b>x</b>} load="visible">u</Clicked>')) });
    assert.deepEqual(diagnostics.map(({ code }) => code), ["SS1900"]);
    assert.match(diagnostics[0]?.message ?? "", /on `<Clicked>` in `<App>`, which has no element of its own in this use,/);
  });

  test("names the use with the `load`, and not one around it that has the same", async () => {
    const { "src/components/app.tsx": app = "", ...others } = chosenFiles([], '<Box load="visible"><i>y</i></Box>');
    const box = `import { Clicked } from "./chosen";\nimport type { Children } from "statosphere";\nexport function Box({ children }: { children?: Children }) { return <div onClick={() => console.log("box")}><Clicked id="u" render={<b>x</b>} load="visible">u</Clicked>{children}</div>; }\n`;
    const { diagnostics } = await build({ root: written("row-props-chosen-load-inside", { ...others, "src/components/box.tsx": box, "src/components/app.tsx": `import { Box } from "./box";\n${app}` }) });
    assert.deepEqual(diagnostics.map(({ code, file }) => [code, file]), [["SS1900", "src/components/box.tsx"]]);
    assert.match(diagnostics[0]?.message ?? "", /on `<Clicked>` in `<Box>`,/);
  });

  for (const [row, message] of Object.entries(chosenAway)) {
    test(`is refused where the row gives it: ${row}`, async () => {
      const { diagnostics } = await build({ root: written("row-props-chosen-away", chosenFiles([row])) });
      assert.deepEqual(diagnostics.map(({ code }) => code), ["SS1300"]);
      assert.match(diagnostics[0]?.message ?? "", message);
    });
  }
});

describe("a side whose component hands on to one that returns several elements only where it is given a prop", { concurrency: false }, () => {
  for (const [name, given] of Object.entries(handedElsewhere)) {
    test(`builds where this use gives none and the prop is given ${name}`, async () => {
      const root = written("row-props-handed", handedFiles(given));
      assert.deepEqual(await check(root), { code: 0, text: "" });
      assert.deepEqual((await build({ root })).diagnostics, []);
      assert.match(readFileSync(join(root, "dist", "index.html"), "utf8"), /<div class="side"><button type="button" class="trigger"[^>]*>Goes<\/button><\/div>/);
    });
  }
});

describe("a wrapper of one that returns several elements only where it is given a prop", { concurrency: false }, () => {
  const press = `<button type="button" class="count" onClick={(event) => (event.currentTarget.textContent = "1")}>0</button>`;
  const parts = `import type { Children } from "statosphere";
type Props = { id?: string; label?: string; render?: JSX.Element; kind?: string; big?: boolean; children?: Children };
const Two = ({ children }: { children?: Children }) => <><i>two</i>{children}</>;
const pick = (given: JSX.Element | undefined) => given;
export function Clicked({ id, label, render, children }: Props) {
  return render ? <Two>${press}{render}{children}</Two> : <li id={id} title={label}>${press}{children}</li>;
}
export function Kind({ id, label, kind = "group", children }: Props) {
  return kind === "group" ? <Two>${press}{children}</Two> : <li id={id} title={label}>${press}{children}</li>;
}
export const Entity = ({ id, label, kind, children }: Props) => (kind === "a&b" ? <Two>${press}{children}</Two> : <li id={id} title={label}>${press}{children}</li>);
export const Called = ({ id, label, render, children }: Props) => <Clicked id={id} label={label} render={pick(render)}>{children}</Clicked>;
export const Either = ({ id, label, render, big, children }: Props) => (big ? <Clicked id={id} label={label} render={render}>{children}</Clicked> : <Clicked id={id} label={label}>{children}</Clicked>);
export const Split = ({ id, label, render, kind, big, children }: Props) => (big ? <Clicked id={id} label={label} render={render}>{children}</Clicked> : <Entity id={id} label={label} kind={kind}>{children}</Entity>);
`;
  const files = (name: string, given: string, beside = ""): Record<string, string> => ({
    "src/components/parts.tsx": parts,
    "src/components/app.tsx": `import { ${name} } from "./parts";
export function App() {
  let items = $state([{ id: "a" }]);
  let shown = $state(true);
  return <section><button type="button" onClick={() => { items = [...items, { id: "b" }]; shown = !shown; }}>x</button><ul>{items.map((item) => <${name} key={item.id} id={item.id} label={item.id}${given}>x</${name}>)}</ul><ol>{shown && <${name} label={items[0]?.id ?? ""}${given}>x</${name}>}</ol><div class="beside">${beside}</div></section>;
}
`,
    "src/pages/index.tsx": 'import { App } from "../components/app";\nexport default () => <main><App /></main>;\n',
  });

  for (const [name, beside] of [["Called", ""], ["Either", "<Either big render={<b>r</b>}>s</Either>"], ["Split", '<Split big render={<b>r</b>}>s</Split><Split kind="a&amp;b">s</Split>']] as const) {
    test(`builds where the use comes to one element: ${name}`, async () => {
      const root = written("row-props-wrapper", files(name, "", beside));
      assert.deepEqual(await check(root), { code: 0, text: "" });
      assert.deepEqual((await build({ root })).diagnostics, []);
      const page = readFileSync(join(root, "dist", "index.html"), "utf8");
      assert.match(page, /<ul[^>]*><li id="a"/);
      if (beside !== "") assert.match(page, /<div class="beside"><template data-c="\w+"><\/template><i>two<\/i><button[^>]*>0<\/button><b>r<\/b>s/, "a wrapper that is given no state starts nothing around the template of the other");
    });
  }

  for (const [name, away, one] of [
    ["Given", " render={<b>r</b>}", ""],
    ["Either", " big render={<b>r</b>}", " render={<b>r</b>}"],
    ["Picked", " label={String(items.length)} big", " label={String(items.length)}"],
  ] as const) {
    const wrapped = (given: string): Record<string, string> => {
      const { "src/components/parts.tsx": source = "", ...others } = files(name, "", `<${name} id="s"${given} load="visible">s</${name}>`);
      const more = `export const Given = ({ id, label, render: given, children }: Props) => <Clicked id={id} label={label} render={given}>{children}</Clicked>;
export const Picked = ({ id, label, big, children }: Props) => <Clicked id={id} label={label} render={big ? <b>r</b> : undefined}>{children}</Clicked>;
`;
      return { ...others, "src/components/parts.tsx": source + more };
    };

    test(`is refused a \`load\` in a use that comes to several elements: ${name}`, async () => {
      const { diagnostics } = await build({ root: written("row-props-load-several", wrapped(away)) });
      assert.deepEqual(diagnostics.map(({ code }) => code), ["SS1900"]);
      assert.match(diagnostics[0]?.message ?? "", new RegExp(`^The \`load\` attribute on \`<${name}>\` in \`<App>\`, which .*has no element of its own in this use, is not supported`));
    });

    test(`keeps a \`load\` in a use that comes to one element: ${name}`, async () => {
      const root = written("row-props-load-one", wrapped(one));
      assert.deepEqual((await build({ root })).diagnostics, []);
      assert.match(readFileSync(join(root, "dist", "index.html"), "utf8"), /<div class="beside"><li id="s"[^>]* data-l="visible"/);
    });
  }

  test("is not settled by an entity in the text of an attribute, so the finished page decides", async () => {
    await assert.rejects(build({ root: written("row-props-entity", files("Entity", ' kind="a&amp;b"')) }), /The list of `<App>` has rows that are text, given by the component that is the row/);
  });

  test("asks a spread of other props for the one that decides", async () => {
    const { "src/components/app.tsx": app = "", ...others } = files("Spread", "");
    others["src/components/parts.tsx"] += "export function Spread({ render, big, children }: Props) {\n  const more = { big, render };\n  $effect(() => void document.title);\n  return <Clicked id=\"s\" {...{ big }} {...more}>{children}</Clicked>;\n}\n";
    const root = written("row-props-spread", { ...others, "src/components/app.tsx": app.replace(/<ul>.*<\/ol>/, "<ol>{shown && <Spread>x</Spread>}</ol><p><Spread render={<b>r</b>}>y</Spread></p>") });
    assert.deepEqual(await check(root), { code: 0, text: "" });
    assert.deepEqual((await build({ root })).diagnostics, []);
    const page = readFileSync(join(root, "dist", "index.html"), "utf8");
    assert.match(page, /<ol><li id="s"/);
    assert.match(page, /<p><template data-c=/);
  });

  for (const [given, message] of [["", /`<Kind>`, which is without `kind` here,/], [' kind="group"', /`<Kind>`, which is given `kind` here,/]] as const) {
    test(`names the prop that has a default,${given || " not given"}`, async () => {
      const { diagnostics } = await build({ root: written("row-props-default", files("Kind", given)) });
      assert.ok(diagnostics.some(({ code, message: text }) => code === "SS1300" && message.test(text)), diagnostics.map(({ message: text }) => text).join("\n"));
    });
  }
});

describe("a component that chooses its result by any plain test of a prop", { concurrency: false }, () => {
  for (const [name, isBeside, handler] of [["alone", false, false], ["beside a use that comes to several elements", true, false], ["beside such a use with a handler", true, true]] as const) {
    test(`is a row and a side where its use comes to one element, ${name}`, async () => {
      const root = written("row-props-tested", testedFiles(handler, isBeside));
      assert.deepEqual(await check(root), { code: 0, text: "" });
      assert.deepEqual((await build({ root })).diagnostics.filter(({ severity }) => severity === "error"), []);
      const page = readFileSync(join(root, "dist", "index.html"), "utf8");
      for (const tested of testedNames) {
        assert.match(page, new RegExp(`<ul class="${tested}"[^>]*><li id="${tested}-a"`), tested);
        assert.match(page, new RegExp(`<ul class="side-${tested}"[^>]*><li `), tested);
      }
    });
  }
});

test("a value that may be missing stands in its box in the page, also where the list sends it to the row", async () => {
  const cell = (type: string): string =>
    `function Cell({ k, onSay }: { ${type}; onSay: () => void }) {\n  let open = $state(true);\n  return <p><button type="button" onClick={() => { open = !open; onSay(); }}>turn</button>{open ? <b>{String(k)}</b> : null}</p>;\n}\nfunction List({ k }: { ${type} }) {\n  let rows = $state([1]);\n  return <ul>{rows.map((row) => <li key={row}><Cell k={k} onSay={() => (rows = [1, 2])} /></li>)}</ul>;\n}\nexport default function Page() {\n  let n = $state(4);\n  return <main><i onClick={() => (n += 1)}>n</i><List k={n} /></main>;\n}\n`;
  for (const [type, given] of [["k?: number", "[[null]]"], ["k: number | null", "[null]"]] as const) {
    const root = written("row-props-boxed", { "src/pages/index.tsx": cell(type) });
    assert.deepEqual((await build({ root })).diagnostics, []);
    const page = readFileSync(join(root, "dist", "index.html"), "utf8");
    assert.equal(/<li[^>]*><p[^>]* data-p="([^"]*)"/.exec(page)?.[1], given, type);
  }
});
