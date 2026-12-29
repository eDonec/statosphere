import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { after, describe, test } from "node:test";
import { build } from "../src/build/index.ts";
import { openDev } from "./helpers/dev.ts";
import { devFiles } from "./helpers/dev-site.ts";
import { openEmitter } from "./helpers/emit.ts";
import { removeSite, writeSite } from "./helpers/site.ts";

const given = 'type Given = (given: { payload: string | null; onReset?: () => void }) => Children;\n';
const root = (child: string, type = "children?: Children | Given", props = "children"): string =>
  `export function Root({ ${props} }: { ${type} }) {\n  let payload = $state<string | null>(null);\n  return <div><button type="button" onClick={() => (payload = "one")}>One</button><section>${child}</section></div>;\n}\n`;
const both = root('{typeof children === "function" ? children({ payload }) : children}');
const module = (component: string, uses: string, more = ""): string => `import type { Children } from "statosphere";\n${given}${more}${component}export default () => <main>${uses}</main>;\n`;
const text = '{({ payload }) => <p>{payload ?? "none"}</p>}';
const inPage = (uses: string): string => `export function App() {\n  let n = $state(0);\n  return <main><b onClick={() => (n += 1)}>{n}</b>${uses}</main>;\n}\n`;

const refused: readonly (readonly [string, string, string, RegExp])[] = [
  ["several elements", module(both, '<Root>{({ payload }) => <><h2>{payload ?? ""}</h2><p>x</p></>}</Root>'), "SS1001", /`Page\$children` is a live component and must return one HTML element/],
  ["an element or nothing", module(both, "<Root>{({ payload }) => payload && <p>{payload}</p>}</Root>"), "SS1900", /A root that `Page\$children` chooses by `payload`/],
  ["a text", module(both, '<Root>{({ payload }) => payload ?? "none"}</Root>'), "SS1001", /A function that `Root` is given as `children` returns no HTML element.*Put one element around/s],
  ["a text from a function with a name", module(both, "<Root>{shown}</Root>", 'const shown = ({ payload }: { payload: string | null }): string | number => { return payload ?? 1; };\n'), "SS1001", /returns no HTML element/],
  ["state of the page", module(both, "<App />", inPage("<Root>{({ payload }) => <p>{payload ?? n}</p>}</Root>")), "SS1900", /`n` of `App`, read in a function that another component calls,.*pass it on in the object: `children\(\{ …, n \}\)`\. Or make a component of the part that needs it/s],
  ["state of the page in a prop", module(root("{show({ payload })}", "show: (given: { payload: string | null }) => JSX.Element", "show"), "<App />", inPage("<Root show={({ payload }) => <p>{payload ?? n}</p>} />")), "SS1900", /pass it on in the object: `show\(\{ …, \.\.\.rest \}\)`/],
  ["a handler that changes state of the page", module(both, "<App />", inPage("<Root>{({ payload }) => <p onClick={() => (n += 1)}>{payload ?? \"\"}</p>}</Root>")), "SS1900", /`n` of `App`, read in a function that another component calls,/],
  ["an object that is not written out", module(root("{children(given)}", "children: (given: { payload: string | null }) => JSX.Element").replace("  return", "  const given = $derived({ payload });\n  return"), `<Root>${text}</Root>`), "SS1900", /`children\(given\)`, which makes elements from what follows state,.*`\{children\(\{ name: … \}\)\}`/s],
  ["a row of a client list", module(root("{all.map((one) => <i key={one}>{children({ payload: one })}</i>)}", "children: (given: { payload: string | null }) => JSX.Element").replace("  return", "  let all = $state([\"a\"]);\n  $effect(() => { all = [payload ?? \"b\"]; });\n  return"), `<Root>${text}</Root>`), "SS1310", /calls a function that the parent gives/],
  ["what is not JSON, where client code reads it", module(root("{children({ payload: new Map([[payload, 1]]) })}", "children: (given: { payload: Map<string | null, number> }) => JSX.Element"), '<Root>{({ payload }) => <p onClick={() => console.log(payload.size)}>x</p>}</Root>'), "SS1131", /`payload`/],
  ["a function of the component around, called with what follows", module(both, '<Outer textOf={(text) => text + "!"} />', 'export function Outer({ textOf }: { textOf: (text: string) => string }) { return <Root>{({ payload }) => <p>{textOf(payload ?? "none")}</p>}</Root>; }\n'), "SS1900", /`textOf` of `Outer`, read in a function that another component calls,.*`children\(\{ …, textOf \}\)`/s],
  ["the same in an attribute", module(both, '<Outer textOf={(text) => text + "!"} />', 'export function Outer({ textOf }: { textOf: (text: string) => string }) { return <Root>{({ payload }) => <p title={textOf(payload ?? "none")}>x</p>}</Root>; }\n'), "SS1900", /`textOf` of `Outer`, read in a function that another component calls,.*`children\(\{ …, textOf \}\)`/s],
  ["the same through its props", module(both, '<Outer textOf={(text) => text + "!"} />', 'export function Outer(props: { textOf: (text: string) => string }) { return <Root>{({ payload }) => <p>{props.textOf(payload ?? "none")}</p>}</Root>; }\n'), "SS1900", /`props\.textOf` of `Outer`, read in a function that another component calls,.*`children\(\{ …, textOf \}\)`/s],
  ["the same through the rest of its props", module(both, '<Outer textOf={(text) => text + "!"} />', 'export function Outer({ ...rest }: { textOf: (text: string) => string }) { return <Root>{({ payload }) => <p>{rest.textOf(payload ?? "none")}</p>}</Root>; }\n'), "SS1900", /`rest\.textOf` of `Outer`, read in a function that another component calls,.*`children\(\{ …, textOf \}\)`/s],
  ["the same with another function beside it", module(both, '<Outer textOf={(text) => text + "!"} />', 'export function Outer({ textOf }: { textOf: (text: string) => string }) { return <Root>{({ payload }) => <p>{(textOf ?? String)(payload ?? "none")}</p>}</Root>; }\n'), "SS1900", /`textOf` of `Outer`, read in a function that another component calls,.*`children\(\{ …, textOf \}\)`/s],
  ["a call whose test follows", module(both, '<Outer textOf={(text) => text + "!"} />', 'export function Outer({ textOf }: { textOf: (text: string) => string }) { return <Root>{({ payload }) => <p>{payload === null ? textOf("a") : "b"}</p>}</Root>; }\n'), "SS1900", /`textOf` of `Outer`, read in a function that another component calls,.*`children\(\{ …, textOf \}\)`/s],
  ["the same through a component that calls it", module(both, '<Outer textOf={(text) => text + "!"} />', 'function Leaf({ v, textOf }: { v: string | null; textOf: (text: string) => string }) { return <b>{textOf(v ?? "n")}</b>; }\nexport function Outer({ textOf }: { textOf: (text: string) => string }) { return <Root>{({ payload }) => <p><Leaf v={payload} textOf={textOf} /></p>}</Root>; }\n'), "SS1900", /`textOf` of `Outer`, read in a function that another component calls,.*`children\(\{ …, textOf \}\)`/s],
  ["the same in a handler", module(both, '<Outer textOf={(text) => text + "!"} />', 'export function Outer({ textOf }: { textOf: (text: string) => string }) { return <Root>{({ payload }) => <p onClick={() => { document.title = textOf("still"); }}>{payload ?? ""}</p>}</Root>; }\n'), "SS1900", /`textOf` of `Outer`, read in a function that another component calls,.*`children\(\{ …, textOf \}\)`/s],
];

const accepted: readonly (readonly [string, string])[] = [
  ["both", module(both, `<Root>${text}</Root><Root><i>Plain</i></Root><Root />`)],
  ["a tag", module(root("<Tag payload={payload} />", "children: (given: { payload: string | null }) => JSX.Element", "children: Tag"), `<Root>${text}</Root>`)],
  ["a prop", module(root("{render({ payload })}", "render: (given: { payload: string | null }) => JSX.Element", "render"), `<Root render=${text} />`)],
  ["a name", module(both, "<Root>{shown}</Root>", 'const shown = ({ payload }: { payload: string | null }) => <p>{payload ?? "none"}</p>;\n')],
  ["`&&`", module(root('{typeof children === "function" && children({ payload })}'), `<Root>${text}</Root><Root />`)],
  ["an element around the call in a side", module(root('{typeof children === "function" ? <b>{children({ payload })}</b> : children}'), `<Root>${text}</Root><Root />`)],
  ["the whole object", module(both, '<Root>{(given) => <p>{given.payload ?? "none"}</p>}</Root>')],
  ["a handler that one use takes and another does not", module(root('{typeof children === "function" ? children({ payload, onReset: () => (payload = null) }) : children}'), `<Root>${text}</Root><Root>{({ onReset }) => <button type="button" onClick={onReset}>x</button>}</Root>`)],
  ["a function of the component around, called with what the build has", module(both, '<Outer textOf={(text) => text + "!"} />', 'export function Outer({ textOf }: { textOf: (text: string) => string }) { return <Root>{({ payload }) => <p title={payload ?? undefined}>{textOf("still")}</p>}</Root>; }\n')],
  ["a function of the component around, called in a row of the build", module(both, '<Outer textOf={(text) => text + "!"} />', 'export function Outer({ textOf }: { textOf: (text: string) => string }) { return <Root>{({ payload }) => <p title={payload ?? undefined}>{["a"].map((one) => <i>{textOf(one)}</i>)}</p>}</Root>; }\n')],
];

describe("a function that a component gives its state", () => {
  const plain = module(both, "<Root><i>Plain</i></Root>");
  const passed = module(root("{children({ payload, n })}", "n: number; children: (given: { payload: string | null; n: number }) => JSX.Element", "n, children"), "<App />", inPage("<Root n={n}>{({ payload, n }) => <p title={payload ?? \"\"}>{n}</p>}</Root>"));
  const named = module(both, "<App />", inPage("<Root>{shown}</Root>").replace("  return", "  const shown = ({ payload }: { payload: string | null }) => <p>{payload ?? n}</p>;\n  return"));
  const later = `function Leaf({ textOf }: { textOf: (n: number) => string }) { let said = $state(""); return <button type="button" onClick={() => (said = textOf(1))}>{said}</button>; }
function Named({ mark }: { mark: string }) { return <p><Leaf textOf={(n) => mark + n} /></p>; }
function Whole(props: { mark: string }) { return <p><Leaf textOf={(n) => props.mark + n} /></p>; }
export default function Page() { let mark = $state("a"); return <main><button type="button" onClick={() => (mark += "b")}>x</button><Named mark={mark} /><Whole mark={mark} /></main>; }
`;
  const without = module(root("{children}", "children?: Children"), "<Root><i>Plain</i></Root>");
  const all: readonly (readonly [string, string])[] = [...refused.map(([, source], at) => [`refused-${at}.tsx`, source] as const), ...accepted.map(([, source], at) => [`accepted-${at}.tsx`, source] as const), ["later.tsx", later], ["plain.tsx", plain], ["passed.tsx", passed], ["named.tsx", named], ["without.tsx", without], ["text.tsx", module("", '<Root textOf={({ n }) => `No ${n}`} />', 'export function Root({ textOf }: { textOf: (given: { n: number }) => string }) {\n  let n = $state(1);\n  return <p onClick={() => (n = 2)}>{textOf({ n })}</p>;\n}\n')]];
  const emitter = openEmitter("given-state-unit", Object.fromEntries(all));
  after(() => {
    emitter.close();
    removeSite("given-state-unit");
  });

  refused.forEach(([name, , code, message], at) => {
    test(`${name} is refused`, () => {
      const { diagnostics } = emitter.emit(`refused-${at}.tsx`);
      assert.deepEqual([...new Set(diagnostics.map((one) => one.code))], [code]);
      assert.match(`${diagnostics[0]?.message}\n${diagnostics[0]?.fix}`, message);
    });
  });

  accepted.forEach(([name], at) => {
    test(`${name} compiles, and the function has a script of its own`, () => {
      const { diagnostics, client } = emitter.emit(`accepted-${at}.tsx`);
      assert.deepEqual(diagnostics, []);
      assert.match(client?.code ?? "", /export function \$(?:(?:Page|Outer)\$(?:children|render)|shown)\(\$root\) \{\n {2}\$receive/);
      assert.match(client?.code ?? "", /\$push\(\$e\d, \[payload\]\)/);
    });
  });

  test("a component keeps a prop that a function it gives reads later", () => {
    const { diagnostics, client } = emitter.emit("later.tsx");
    assert.deepEqual(diagnostics, []);
    assert.match(client?.code ?? "", /let mark = .*;[\s\S]* mark = \$n0/);
    assert.match(client?.code ?? "", /let \$l_mark = .*;[\s\S]* \$l_mark = \$n0/);
  });

  test("a component that may take a function has the script of one that may not, where it gets plain children", () => {
    const code = (file: string): string => emitter.emit(file).client?.code.replaceAll(/data-([a-z])=\w{4}/g, "data-$1=id") ?? "";
    assert.equal(code("plain.tsx"), code("without.tsx"));
    assert.ok((emitter.emit("accepted-0.tsx").client?.code ?? "").replaceAll(/data-([a-z])=\w{4}/g, "data-$1=id").includes(code("plain.tsx").replace(/[\s\S]*export function \$Root\(\$root\) /, "")));
  });

  test("state of the page reaches the function in the object, as the message says", () => {
    const { diagnostics, client } = emitter.emit("passed.tsx");
    assert.deepEqual(diagnostics, []);
    assert.match(client?.code ?? "", /\$push\(\$e\d, \[n, payload\]\)/);
  });

  test("a function with a name may be given in several places, so the message names no prop", () => {
    const { diagnostics } = emitter.emit("named.tsx");
    assert.match(diagnostics.find(({ code }) => code === "SS1900")?.fix ?? "", /pass it on in the object that it calls the function with\. Or make/);
  });

  test("a function that returns a text stays a text", () => {
    assert.match(emitter.emit("text.tsx").client?.code ?? "", /textContent = \$root\.\$given\?\.textOf\(\{ n \}\)/);
  });

  // Another component asks whether it is a function, so nothing beside the call says that it may never come.
  const apart = `import type { Children } from "statosphere";\n${given}function Payload({ children }: { children: Given }) {\n  let payload = $state<string | null>(null);\n  return <div><button type="button" onClick={() => (payload = "one")}>One</button><section>{children({ payload })}</section></div>;\n}\nexport function Root({ children }: { children?: Children | Given }) {\n  return <div>{typeof children === "function" ? <Payload>{children}</Payload> : children}</div>;\n}\n`;
  const page = (from: string, use: string): string => `import { Root } from "${from}";\nexport default () => <main>${use}</main>;\n`;
  const kit = { "node_modules/kit/package.json": JSON.stringify({ name: "kit", type: "module", exports: { ".": "./root.tsx" }, statosphere: true, peerDependencies: { statosphere: "*" } }), "node_modules/kit/root.tsx": apart };
  const places: readonly (readonly [string, Record<string, string>, string])[] = [["the site", { "src/root.tsx": apart }, "../root"], ["a package", kit, "kit"]];
  for (const [where, files, from] of places) {
    test(`a component of ${where} hands children on to one that calls them, with and without a use that gives a function`, async () => {
      for (const others of [{} as Record<string, string>, { "src/pages/given.tsx": page(from, `<Root>${text}</Root>`) }]) {
        const site = writeSite("given-state-apart", { ...devFiles, ...files, "src/pages/index.tsx": page(from, "<Root><p>Plain</p></Root>"), ...others });
        try {
          const { diagnostics } = await build({ root: site });
          assert.deepEqual(diagnostics, []);
          const html = readFileSync(join(site, "dist", "index.html"), "utf8");
          assert.match(html, /<main><div><p>Plain<\/p><\/div><\/main>/);
          assert.doesNotMatch(html, /<script/);
          if (Object.keys(others).length === 0) continue;
          const given = readFileSync(join(site, "dist", "given", "index.html"), "utf8");
          assert.match(given, /<p[^>]*>none<\/p>/);
          assert.match(given, /<script type="module"/);
        } finally {
          removeSite("given-state-apart");
        }
      }
    });
  }

  test("a component without state writes what the function returns, whatever it is", async () => {
    const site = "given-state-still";
    const folder = writeSite(site, { ...devFiles, "src/pages/index.tsx": `import type { Children } from "statosphere";\n${given}function Root({ children }: { children?: Children | Given }) {\n  return <div>{typeof children === "function" ? children({ payload: "A" }) : children}</div>;\n}\nexport default () => <main><Root>{({ payload }) => payload ?? "none"}</Root><Root>{({ payload }) => <><i>1</i><b>{payload}</b></>}</Root><Root>plain</Root></main>;\n` });
    try {
      assert.deepEqual((await build({ root: folder })).diagnostics, []);
      assert.match(readFileSync(join(folder, "dist/index.html"), "utf8"), /<main><div>A<\/div><div><i>1<\/i><b>A<\/b><\/div><div>plain<\/div><\/main>/);
    } finally {
      removeSite(site);
    }
  });

  test("in dev, a component follows the type of its function where only the module of the type changes", async () => {
    const site = "given-state-dev";
    const asText = 'export type Fill = (given: { payload: string }) => string;\nexport const fill: Fill = ({ payload }) => `No ${payload}`;\n';
    const asJsx = 'export type Fill = (given: { payload: string }) => JSX.Element;\nexport const fill: Fill = ({ payload }) => <b>{payload}</b>;\n';
    const folder = writeSite(site, {
      ...devFiles,
      "src/fill.tsx": asText,
      "src/root.tsx": 'import type { Fill } from "./fill.tsx";\nexport function Root({ of }: { of: Fill }) {\n  let payload = $state("one");\n  return <div onClick={() => (payload = "two")}>{of({ payload })}</div>;\n}\n',
      "src/pages/index.tsx": 'import { Root } from "../root.tsx";\nimport { fill } from "../fill.tsx";\nexport default () => <main><Root of={fill} /></main>;\n',
    });
    const project = await openDev(folder);
    const main = async (): Promise<string> => (await (await fetch(project.url)).text()).match(/<main[\s\S]*?<\/main>/)?.[0] ?? project.log.join("\n");
    try {
      assert.match(await main(), /<div[^>]*>No one<\/div>/);
      for (const [text, shows] of [[asJsx, /<b data-c="\w+" data-o="[\w.]+">one<\/b>/], [asText, /<div[^>]*>No one<\/div>/], [asJsx, /<b data-c="\w+" data-o="[\w.]+">one<\/b>/]] as const) {
        await project.after(() => project.write("src/fill.tsx", text));
        assert.match(await main(), shows, project.log.join("\n"));
      }
    } finally {
      await project.close();
      removeSite(site);
    }
  });

  test("a function whose type does not tell that it returns no element stops the build with the same code", async () => {
    const site = "given-state-text";
    const folder = writeSite(site, { ...devFiles, "src/pages/index.tsx": module(both, '<Root>{({ payload }) => (payload ?? "none") as Children}</Root>') });
    try {
      const { diagnostics } = await build({ root: folder });
      assert.deepEqual(diagnostics.map(({ code }) => code), ["SS1001"]);
      assert.match(diagnostics[0]?.fix ?? "", /It returns one element/);
    } finally {
      removeSite(site);
    }
  });
});
