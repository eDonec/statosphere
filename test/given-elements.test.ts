import { deepEqual, equal, match, rejects } from "node:assert/strict";
import { readFileSync, writeFileSync } from "node:fs";
import { describe, it } from "node:test";
import { build } from "../src/build/index.ts";
import { check } from "../src/cli/commands/check.ts";
import { devFiles } from "./helpers/dev-site.ts";
import { removeSite, writeSite } from "./helpers/site.ts";

const props = `{ render?: JSX.Element; children?: Children } & Omit<JSX.IntrinsicElements["button"], "children">`;

const siteOf = (parts: string, page: string): Record<string, string> => ({
  ...devFiles,
  "src/parts.tsx": `import { type Children, Slot } from "statosphere";
type Props = ${props};
${parts}
`,
  "src/pages/index.tsx": `import * as parts from "../parts.tsx";
const { Part } = parts;
${page}
`,
});

const plain = `export function Part({ render, children, ...rest }: Props) {
  return <Slot of={render ?? <button type="button" />} {...rest} data-part>{children}</Slot>;
}`;
const live = `export function Part({ render, children, ...rest }: Props) {
  let on = $state(false);
  return <Slot of={render ?? <button type="button" />} {...rest} aria-pressed={on} onClick={() => (on = !on)}>{children}</Slot>;
}`;
const page = (use: string): string => `export default () => <main>${use}</main>;`;

let count = 0;
async function built<T>(files: Record<string, string>, read: (root: string, diagnostics: Awaited<ReturnType<typeof build>>["diagnostics"]) => T): Promise<T> {
  const site = `given-elements-${process.pid}-${count++}`;
  const root = writeSite(site, { ...files, "src/pages/index.tsx": (files["src/pages/index.tsx"] as string).replace(/import \* as parts from "(.*)";\nconst \{ (.*) \} = parts;/, 'import { $2 } from "$1";') });
  try {
    return read(root, (await build({ root })).diagnostics);
  } finally {
    removeSite(site);
  }
}

const mainOf = (files: Record<string, string>): Promise<string> =>
  built(files, (root, diagnostics) => {
    deepEqual(diagnostics, []);
    return /<main>(.*)<\/main>/s.exec(readFileSync(`${root}/dist/index.html`, "utf8"))?.[1] ?? "";
  });

describe("an element given to a component that adds to it", () => {
  const written: readonly [name: string, parts: string, use: string, html: string][] = [
    ["none", plain, "<Part>a</Part>", `<button data-part="" type="button">a</button>`],
    ["a plain element", plain, `<Part render={<a href="#x" class="own" />} class="use">a</Part>`, `<a class="own use" data-part="" href="#x">a</a>`],
    ["an element with its own children", plain, `<Part render={<a href="#x">own</a>}>a</Part>`, `<a data-part="" href="#x">own</a>`],
    ["an element with a style", plain, `<Part render={<i style="top: 1px" />} style="left: 0">a</Part>`, `<i style="left: 0;top: 1px" data-part="">a</i>`],
    ["an own attribute that is undefined", plain, `<Part render={<i title={undefined} />} title="use">a</Part>`, `<i title="use" data-part="">a</i>`],
    ["the default of the parameter", `export function Part({ render = <b title="spare" />, children, ...rest }: Props) {
  return <Slot of={render} {...rest}>{children}</Slot>;
}`, "<Part>a</Part>", `<b title="spare">a</b>`],
    ["a function", plain, `<Part render={(given: object) => <em {...given} id="f" />}>a</Part>`, `<em data-part="" id="f">a</em>`],
    ["another prop name", `export function Inner({ as, children, ...rest }: Omit<Props, "render"> & { as?: JSX.Element }) {
  return <Slot of={as ?? <b />} {...rest}>{children}</Slot>;
}
export function Part({ render, children }: Props) {
  return <Inner as={render} title="part">{children}</Inner>;
}`, `<Part render={<a href="#x" />}>a</Part>`, ""],
    ["another prop name, with the rest", `export function Inner({ as, children, ...rest }: Omit<Props, "render"> & { as?: JSX.Element }) {
  return <Slot of={as ?? <b />} {...rest}>{children}</Slot>;
}
export function Part({ render, children, ...rest }: Props) {
  return <Inner as={render} title="part" id={rest.id}>{children}</Inner>;
}`, `<Part id="p" render={<a href="#x" class="own" />}>a</Part><Part>b</Part>`, `<a title="part" id="p" href="#x" class="own">a</a><b title="part">b</b>`],
    ["two <Slot>s in a choice of the root", `export function Part({ render, children, href, ...rest }: Props & { href?: string }) {
  return href ? <Slot of={render ?? <a />} href={href} {...rest}>{children}</Slot> : <Slot of={render ?? <button type="button" />} {...rest}>{children}</Slot>;
}`, `<Part href="#x">a</Part><Part>b</Part><Part render={<i id="i" />}>c</Part>`, `<a href="#x">a</a><button type="button">b</button><i id="i">c</i>`],
  ];
  for (const [name, parts, use, html] of written) {
    if (html === "") continue;
    it(`writes ${name}, with no script`, async () => {
      equal(await mainOf(siteOf(parts, page(use))), html);
    });
  }

  const refused: readonly [name: string, parts: string, page: string, message: RegExp, fix: RegExp][] = [
    ["a choice in `of`", plain.replace(`render ?? <button type="button" />`, `rest.id ? <a href="#x" /> : <button type="button" />`), page("<Part>a</Part>"), /choice between elements in the `of`/, /return rest\.id \? <Slot of=\{<a href="#x" \/>\}/],
    ["a fragment in `of`", plain.replace(`render ?? <button type="button" />`, "<><b /></>"), page("<Part>a</Part>"), /A fragment in the `of`/, /of=\{render \?\? </],
    ["no `of`", plain.replace(` of={render ?? <button type="button" />}`, ""), page("<Part>a</Part>"), /`<Slot>` without `of`/, /<Slot of=/],
    ["a handler on the default", plain.replace(`<button type="button" />`, `<button onClick={() => undefined} />`), page("<Part>a</Part>"), /The handler `onClick` on the element/, /Write it on `<Slot>`/],
    ["children in the default", plain.replace(`<button type="button" />`, "<button>x</button>"), page("<Part>a</Part>"), /Children on the element/, /Write it on `<Slot>`/],
    ["a component without the rest", `export function Part({ render }: Props) {\n  return <Slot of={render ?? <b />} title="a" />;\n}`, page("<Part>a</Part>"), /does not take the rest of its props/, /\.\.\.rest/],
    ["`load` on the given element", live, page(`<Part render={<Part load="idle" />}>a</Part>`), /`load` on the element given as `render`/, /<Part load="idle"/],
    ["a fragment given", plain, page("<Part render={<><b /></>}>a</Part>"), /A fragment given as `render` to `<Part>`/, /render=\{<a/],
    ["a choice given", plain, `const x = 1 as number;\n${page(`<Part render={x > 0 ? <a href="#a" /> : <b />}>a</Part>`)}`, /A choice of elements given as `render` to `<Part>`/, /x > 0 \? <Part render=/],
    ["an element by a name", plain, `const link = <a href="#a" />;\n${page("<Part render={link}>a</Part>")}`, /`link`, a name for an element, given as `render`/, /render=\{<a/],
    ["a component between that does not take the rest", `${plain.replace("function Part", "function Inner")}
export function Part({ render, children }: Props) {
  return <Inner render={render}>{children}</Inner>;
}`, page(`<Part render={<a href="#x" />}>a</Part>`), /`render`, passed to `<Inner>` by a component that does not take the rest/, /<Inner render=\{render\} \{\.\.\.rest\}>/],
    ["the prop placed as markup too", plain.replace("{children}</Slot>", "{render}{children}</Slot>"), page(`<Part render={<a href="#x" />}>a</Part>`), /`render` placed as markup/, /only in `of`/],
    ["a ref on a given element", `${live.replace("function Part", "function Inner")}
export function Part() {
  const box = $ref<HTMLElement>();
  $effect(() => box.focus());
  return <p><Inner render={<a href="#x" ref={box} />}>a</Inner></p>;
}`, page("<Part />"), /^A `ref` on the element given as `render` to `<Inner>`/, /around it/],
    ["a ref on a `<Slot>` within an element", `export const Own = ({ ...rest }: Omit<Props, "render">) => <i {...rest as object} />;
export function Part({ render, children, ...rest }: Props) {
  const box = $ref<HTMLElement>();
  $effect(() => box.focus());
  return <p><Slot of={render ?? <b />} {...rest} ref={box}>{children}</Slot></p>;
}`, page("<Part render={<parts.Own />}>a</Part>"), /^A `ref` on a `<Slot>` that is not the root/, /behaviour in `use`/],
  ];
  for (const [name, parts, text, message, fix] of refused) {
    it(`refuses ${name}, and says what to write`, async () => {
      const [found, ...more] = await built(siteOf(parts, text), (_, diagnostics) => diagnostics);
      equal(found?.code, "SS1900", JSON.stringify(found));
      match(found?.message ?? "", message);
      match(found?.fix ?? "", fix);
      deepEqual(more, []);
    });
  }

  const behaviours = (use: string): Record<string, string> => ({
    ...siteOf(`import focusable from "./focusable.client.ts";
import hover from "./hover.client.ts";
export function Button({ children, focusableWhenDisabled, ...rest }: Omit<Props, "render"> & { focusableWhenDisabled?: boolean }) {
  return <button type="button" {...rest} use={focusableWhenDisabled ? focusable : rest.use}>{children}</button>;
}
export function Part({ render, children, openOnHover, ...rest }: Props & { openOnHover?: boolean }) {
  return <Slot of={render ?? <button type="button" />} {...rest} use={openOnHover ? hover : undefined}>{children}</Slot>;
}`, ""),
    "src/hover.client.ts": "export default (_: HTMLElement) => {};\n",
    "src/focusable.client.ts": "export default (_: HTMLElement) => {};\n",
    "src/pages/index.tsx": `import focusable from "../focusable.client.ts";\nimport { Button, Part } from "../parts.tsx";\n${page(use)}\n`,
  });

  it("refuses a behaviour on both, as a trigger that opens on hover and an element with one of its own have", async () => {
    await rejects(built(behaviours("<Part openOnHover render={<i use={focusable} />}>a</Part>"), () => undefined), /src\/parts\.tsx:\d+:\d+: Both the element in `render` and this `<Slot>` have a behaviour in `use`.*Leave `use` out on one of them/s);
  });

  it("refuses a behaviour that a component does not put on its element, as `openOnHover` with `focusableWhenDisabled`", async () => {
    await rejects(built(behaviours("<Part openOnHover render={<Button focusableWhenDisabled />}>a</Part>"), () => undefined), /src\/parts\.tsx:\d+:\d+: This `<Slot>` gives its element a behaviour in `use`.*leave `use` out on one of the two.*\?\? rest\.use/s);
  });

  it("starts a behaviour of either on the one element", async () => {
    match(await mainOf(behaviours("<Part openOnHover render={<Button />}>a</Part>")), /^<button type="button" data-c="[^"]+">a<\/button>$/);
    match(await mainOf(behaviours("<Part render={<Button focusableWhenDisabled />}>a</Part>")), /^<button type="button" data-c="[^"]+">a<\/button>$/);
    match(await mainOf(behaviours("<Part openOnHover>a</Part>")), /^<button type="button" data-c="[^"]+">a<\/button>$/);
  });

  it("keeps apart what the uses of one trigger give, so state in one element reaches no other", async () => {
    const triggers = `export function Strict({ children, disabled, ...rest }: Omit<Props, "render">) {
  if (disabled) return <b>off</b>;
  return <u {...rest}>{children}</u>;
}
export function Plain({ children, ...rest }: Omit<Props, "render">) {
  return <button type="button" {...rest}>{children}</button>;
}
function Whole({ render, children, ...rest }: Props) {
  return <Slot of={render ?? <button type="button" />} {...rest}>{children}</Slot>;
}
export function Part(props: Props) {
  return <Whole data-part="" {...props} />;
}
export function Live() {
  let busy = $state(false);
  return <p><i onClick={() => (busy = !busy)}>go</i><Part render={<Plain disabled={busy} />}>live</Part></p>;
}`;
    await built(
      {
        ...siteOf(triggers, ""),
        "src/pages/index.tsx": `import { Part, Plain, Strict } from "../parts.tsx";\n${page(`<Part render={<Strict title="s" />}>a</Part><Part render={<Plain disabled />}>b</Part>`)}\n`,
        "src/pages/live.tsx": `import { Live } from "../parts.tsx";\n${page("<Live />")}\n`,
      },
      (root, diagnostics) => {
        deepEqual(diagnostics, []);
        equal(/<body>(.*)<\/body>/s.exec(readFileSync(`${root}/dist/index.html`, "utf8"))?.[1], `<main><u data-part="" title="s">a</u><button type="button" data-part="" disabled>b</button></main>`);
      },
    );
  });

  describe("in a library", () => {
    const parts = siteOf(live, "")["src/parts.tsx"] as string;
    const kit = {
      "node_modules/kit/package.json": JSON.stringify({ name: "kit", type: "module", statosphere: true, exports: { ".": "./src/parts.tsx" } }),
      "node_modules/kit/src/parts.tsx": parts,
    };

    it("takes an element of the site and one of its own", async () => {
      const html = await mainOf({ ...devFiles, ...kit, "src/own.tsx": `export const Own = ({ look, ...rest }: { look: string } & JSX.IntrinsicElements["a"]) => <a data-look={look} {...rest} />;\n`, "src/pages/index.tsx": `import { Part } from "kit";\nimport { Own } from "../own.tsx";\n${page(`<Part render={<Own look="x" href="#o" />}>a</Part><Part render={<i id="i" />}>b</Part><Part>c</Part>`)}` });
      match(html, /^<a data-look="x"[^>]* href="#o"[^>]*>a<\/a><i [^>]*id="i"[^>]*>b<\/i><button [^>]*type="button"[^>]*>c<\/button>$/);
    });

    it("builds with no use of it, or none that gives an element", async () => {
      for (const use of ["", "<Part>a</Part>"]) await mainOf({ ...devFiles, ...kit, "src/pages/index.tsx": `${use === "" ? "" : 'import { Part } from "kit";\n'}${page(use)}` });
    });
  });

  it("types the event of a handler, and what `<Slot>` takes", async () => {
    const root = writeSite(`given-elements-types-${process.pid}`, siteOf(`export function Part({ render, children, ...rest }: Props) {
  let at = $state(0);
  return <Slot of={render ?? <button type="button" />} {...rest} aria-expanded={at > 0} commandfor="x" class={["a", at > 0 && "b"]} style={{ top: "1px" }} onClick={(event) => { rest.onClick?.(event); at = event.clientX; }}>{children}</Slot>;
}`, page(`<Part render={<a href="#x" />}>a</Part>`)));
    const written: string[] = [];
    try {
      writeFileSync(`${root}/src/pages/index.tsx`, readFileSync(`${root}/src/pages/index.tsx`, "utf8").replace(/import \* as.*parts;/s, `import { Part } from "../parts";`));
      equal(await check(root, {}, { out: (text: string) => written.push(text), err: (text: string) => written.push(text) } as Parameters<typeof check>[2]), 0, written.join("\n"));
    } finally {
      removeSite(`given-elements-types-${process.pid}`);
    }
  });

  it("lets a component stand twice on one element, each time with another tag on it", async () => {
    match(await mainOf(siteOf(live, page(`<Part render={<Part render={<a href="#x" />} />}>a</Part>`))), /^<a [^>]*data-c="\w+"[^>]* data-b="\w+"[^>]*>a<\/a>$/);
  });

  it("refuses a component that stands twice on one element with itself on it", async () => {
    await rejects(mainOf(siteOf(live, page(`<Part render={<Part render={<Part render={<a href="#x" />} />} />}>a</Part>`))), /`Part` stands twice on one element/);
  });

  it("names the function of a given element that reads state, where the part has state of its own", async () => {
    const parts = `${live}
export function Shown({ value, textOf, children, ...rest }: { value: number; textOf: (value: number) => string } & Props) { return <button type="button" data-text={textOf(value)} {...rest}>{children}</button>; }
export function Demo() { let unit = $state("px"); return <p><i onClick={() => (unit = "em")} /><Part render={<Shown value={1} textOf={(value) => value + unit} />}>x</Part></p>; }`;
    const files = { ...siteOf(parts, ""), "src/pages/index.tsx": `import { Demo } from "../parts.tsx";\n${page("<Demo />")}` };
    await built(files, (_root, found) => {
      deepEqual(found.map(({ code }) => code), ["SS2020"]);
      equal(found[0]?.message, "The value captured here is not JSON: found the function `textOf`.\nThe script of `Part` takes the first value of each use from the page, which cannot hold a function.");
      match(found[0]?.fix ?? "", /^Call `textOf` where it is given/);
    });
  });
});
