import { deepEqual, equal, match, ok, rejects } from "node:assert/strict";
import { readFileSync, writeFileSync } from "node:fs";
import { after, describe, it } from "node:test";
import { build } from "../src/build/index.ts";
import { check } from "../src/cli/commands/check.ts";
import { devFiles } from "./helpers/dev-site.ts";
import { openEmitter } from "./helpers/emit.ts";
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

const namesIn = (text: string): string => {
  const names = new Set([...text.matchAll(/<(?:parts\.)?([A-Z]\w*)/g)].map(([, name]) => name));
  return text.replace(/import \* as parts from "(.*)";\nconst \{ (.*) \} = parts;/, `import { ${[...names].join(", ")} } from "$1";`).replaceAll("parts.", (found, at: number, whole: string) => (whole[at - 1] === "<" ? "" : found));
};

let count = 0;
async function built<T>(files: Record<string, string>, read: (root: string, diagnostics: Awaited<ReturnType<typeof build>>["diagnostics"]) => T): Promise<T> {
  const site = `given-elements-${process.pid}-${count++}`;
  const root = writeSite(site, { ...files, "src/pages/index.tsx": namesIn(files["src/pages/index.tsx"] as string) });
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
    ["an own attribute that is null", plain, `<Part render={<i title={null} />} title="use">a</Part>`, `<i title="use" data-part="">a</i>`],
    ["the rest on an element beside it, without what the given element has", `export function Part({ render, children, ...rest }: Props) {
  return <span {...rest as object}><Slot of={render ?? <b />}>{children}</Slot></span>;
}`, `<Part id="use" render={<a href="#x" class="own" />}>a</Part>`, `<span id="use"><a href="#x" class="own">a</a></span>`],
    ["the props as one object, without the element among them", `export function Part(props: Props) {
  return <Slot of={props.render ?? <b />} {...props} />;
}`, `<Part title="use" render={<a href="#x" />}>a</Part>`, `<a title="use" href="#x">a</a>`],
    ["the default of the parameter", `export function Part({ render = <b title="spare" />, children, ...rest }: Props) {
  return <Slot of={render} {...rest}>{children}</Slot>;
}`, "<Part>a</Part>", `<b title="spare">a</b>`],
    ["a function", plain, `<Part render={(given: object) => <em {...given} id="f" />}>a</Part>`, `<em data-part="" id="f">a</em>`],
    ["another prop name, with the rest", `export function Inner({ as, children, ...rest }: Omit<Props, "render"> & { as?: JSX.Element }) {
  return <Slot of={as ?? <b />} {...rest}>{children}</Slot>;
}
export function Part({ render, children, ...rest }: Props) {
  return <Inner as={render} title="part" id={rest.id}>{children}</Inner>;
}`, `<Part id="p" render={<a href="#x" class="own" />}>a</Part><Part>b</Part>`, `<a title="part" id="p" href="#x" class="own">a</a><b title="part">b</b>`],
    ["a <Slot> in a row that has nothing of the item", `export function Part({ render, ...rest }: Props) {
  return <ul>{["a", "b"].map((item) => <li key={item}><Slot of={render ?? <b />} {...rest}>{item}</Slot></li>)}</ul>;
}`, `<Part render={<a href="#x" />} />`, `<ul><li><a href="#x">a</a></li><li><a href="#x">b</a></li></ul>`],
    ["two <Slot>s in a choice of the root", `export function Part({ render, children, href, ...rest }: Props & { href?: string }) {
  return href ? <Slot of={render ?? <a />} href={href} {...rest}>{children}</Slot> : <Slot of={render ?? <button type="button" />} {...rest}>{children}</Slot>;
}`, `<Part href="#x">a</Part><Part>b</Part><Part render={<i id="i" />}>c</Part>`, `<a href="#x">a</a><button type="button">b</button><i id="i">c</i>`],
  ];
  for (const [name, parts, use, html] of written) {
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
    ["one that gives it another name and does not take the rest", `export function Inner({ as, children, ...rest }: Omit<Props, "render"> & { as?: JSX.Element }) {
  return <Slot of={as ?? <b />} {...rest}>{children}</Slot>;
}
export function Part({ render, children }: Props) {
  return <Inner as={render} title="part">{children}</Inner>;
}`, page(`<Part render={<a href="#x" />}>a</Part>`), /`render`, passed to `<Inner>` by a component that does not take the rest/, /<Inner as=\{render\} \{\.\.\.rest\}>/],
    ["a choice that follows state", `${live}
export function Demo() { let n = $state(0); return <p onClick={() => (n += 1)}><Part render={n > 0 ? <a href="#a" /> : <b />}>a</Part></p>; }`, page("<Demo />"), /A choice of elements given as `render` to `<Part>`/, /n > 0 \? <Part render=\{<a href="#a" \/>\} … \/> : <Part render=\{<b \/>\} … \/>/],
    ["`<Slot>` in a client-list row", `export function Part({ render, ...rest }: Props) {
  let items = $state(["a"]);
  return <ul onClick={() => (items = [...items, "b"])}>{items.map((item) => <li key={item}><Slot of={render ?? <b />} {...rest} title={item}>{item}</Slot></li>)}</ul>;
}`, page(`<Part render={<a href="#x" />} />`), /^`<Slot>` in a client-list row, with an attribute that follows the item/, /<Item render=/],
    ["a component that drops what it is given", `${live}\nexport const Icon = () => <i />;`, page("<Part render={<parts.Icon />}>a</Part>"), /^`onClick` on `<Slot of=\{render\}>`, which is given a component that does not take it/, /given as `render` take the rest of its props/],
    ["state on a `<Slot>` for a component that takes no props", `const Icon = () => <i />;
export function Part({ children }: Props) { let on = $state(false); return <p onClick={() => (on = !on)}><Slot of={<Icon />} title={on ? "on" : "off"}>{children}</Slot></p>; }`, page("<Part />"), /^`title` on `<Slot>`, which is given a component that does not take it/, /^Let `Icon` take the rest of its props/],
    ["state through a part and the part it is in", `${plain}
export const Outer = ({ render, ...rest }: Props) => <Part render={render} {...rest} />;
export const Icon = ({ lang }: { lang?: string }) => <i lang={lang} />;
export function Demo() { let n = $state(0); return <p onClick={() => (n += 1)}><Outer render={<Icon />} lang="de" title={"n" + n} /></p>; }`, page("<parts.Demo />"), /^`title` on `<Outer>`, which is given a component that does not take it/, /^Let `Icon` take the rest of its props/],
    ["a handler through a part", `${plain}
export const Icon = () => <i />;
export function Demo() { let n = $state(0); return <p title={"n" + n}><Part render={<Icon />} onClick={() => (n += 1)} /></p>; }`, page("<parts.Demo />"), /^`onClick` on `<Part>`, which is given a component that does not take it/, /^Let `Icon` take the rest of its props/],
    ["a function that drops what the part changes", `export function Part({ render, ...rest }: { render: () => JSX.Element }) { let on = $state(false); return <Slot of={render} {...rest} aria-pressed={on} />; }`, page("<Part render={() => <i />} />"), /^The function in `render` of `<Part>`, to which `<Slot>` in `Part` adds `aria-pressed`/, /^Let the function take the rest of its props/],
    ["an element after `??` that drops what a use gives", `const Icon = () => <i />;
export const Part = ({ render, ...rest }: Props) => <Slot of={render ?? <Icon />} {...rest} />;
export function Demo() { let n = $state(0); return <p onClick={() => (n += 1)}><Part title={"n" + n} /></p>; }`, page("<parts.Demo />"), /^`title` on `<Slot of=\{render\}>`, which is given a component that does not take it/, /^Let `Icon` take the rest of its props/],
    ["`Slot` as a member of a namespace", `import * as stato from "statosphere";\n${plain.replace("<Slot ", "<stato.Slot ").replace("</Slot>", "</stato.Slot>")}`, page("<Part>a</Part>"), /^`stato\.Slot` is not supported/, /import \{ Slot \} from "statosphere"/],
    ["`Slot` exported again", `${plain}\nexport { Slot };`, page("<Part>a</Part>"), /^`Slot`, exported by a module of the site/, /import \{ Slot \} from "statosphere"/],
    ["`Slot` as a value", `${plain}\nexport const Mine = Slot;`, page("<Part>a</Part>"), /^`Slot` used as a value/, /import \{ Slot \} from "statosphere"/],
    ["class names by a name", `${live}
export function Demo() { let n = $state(0); const names = $derived({ hot: n > 0 }); return <p onClick={() => (n += 1)}><Part render={<a href="#a" class={names} />}>a</Part></p>; }`, page("<Demo />"), /^A `class` for an element that `<Slot>` writes/, /Write the names in place/],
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

  const named = "const Named = ({ title }: { title?: string | undefined }) => <i title={title}>named</i>;";
  const demo = (use: string): string => `export function Demo() { let n = $state(0); let rows = $state([1]); return <div onClick={() => { n += 1; rows = [...rows, n]; }}>${use}</div>; }`;
  const untaken: readonly [name: string, parts: string, use: string, message: RegExp, fix: RegExp][] = [
    ["an attribute that a component with its props whole does not hand on", `${named}\nexport const Icon = (props: Props) => <Named title={props.title} />;`, '<Part render={<Icon />} class={"n" + n} />', /^`class` on `<Part>`, which is given a component that does not take it/, /^Let `Icon` take the rest of its props/],
    ["a handler that a component with its props whole does not hand on", `${named}\nexport const Icon = (props: Props) => <Named title={props.title} />;`, '<Part render={<Icon />} onClick={() => (n += 2)} />', /^`onClick` on `<Part>`, which is given a component that does not take it/, /^Let `Icon` take the rest of its props/],
    ["an attribute in a rest that is not used", "export const Icon = ({ title, ...rest }: Props) => <i title={title} />;", '<Part render={<Icon />} class={"n" + n} />', /^`class` on `<Part>`, which is given a component that does not take it/, /^Let `Icon` take the rest of its props/],
    ["state between the tags of a part whose given component writes no children", "export const Icon = ({ children, ...rest }: Props) => <i {...rest}>icon</i>;", "<Part render={<Icon />}>{n}</Part>", /^State between the tags of `<Part>`, which is given a component that does not write them/, /^Let `Icon` write its `children`/],
    ["state between the tags of a component that takes no children", "export const Icon = () => <i>icon</i>;", "<Icon>{n}</Icon>", /^State between the tags of `<Icon>`, which does not write them/, /^Let `Icon` write its `children`/],
    ["state between the tags of a component that hands on a text in place of its children", 'function Inner(props: JSX.IntrinsicElements["button"]) { return <button type="button" {...props} />; }\nexport function Press(props: JSX.IntrinsicElements["button"]) { return <div><Inner onClick={props.onClick}>x</Inner></div>; }', '<Press title="t" onClick={() => (n += 2)}>{n}</Press>', /^State between the tags of `<Press>`, which does not write them/, /^Let `Press` write its `children`/],
    ["the item of a row between the tags of a component that names its children alone", "export function Lost(_: { children?: Children }) { return <b>x</b>; }", "<ul>{rows.map((one) => <li key={one}><Lost>{one}</Lost></li>)}</ul>", /^State between the tags of `<Lost>`, which does not write them/, /^Let `Lost` write its `children`/],
    ["an element with state between the tags", "export const Icon = () => <i>icon</i>;", '<Part render={<Icon />}><b title={"n" + n}>a</b></Part>', /^State between the tags of `<Part>`, which is given a component that does not write them/, /^Let `Icon` write its `children`/],
    ["state between the tags alone, beside a function in place that writes no children", "export function Inside({ render, children, ...rest }: Props) { return <span><Slot of={render ?? <button type=\"button\" />} {...rest}>{children}</Slot></span>; }", "<Inside render={() => <i>icon</i>}>{n}</Inside>", /^State between the tags of `<Inside>`, which is given a component that does not write them/, /^Let the function write its `children`/],
    ["a row between the tags", "export const Icon = () => <i>icon</i>;", '<ul>{rows.map((one) => <li key={one}><Part render={<Icon />}>{one}</Part></li>)}</ul>', /^State between the tags of `<Part>`, which is given a component that does not write them/, /^Let `Icon` write its `children`/],
  ];
  for (const [name, parts, use, message, fix] of untaken) {
    it(`refuses ${name}`, async () => {
      const found = await built(siteOf(`${plain}\n${parts}\n${demo(use)}`, page("<parts.Demo />")), (_, diagnostics) => diagnostics);
      deepEqual(found.map(({ code }) => code), ["SS1900"]);
      match(found[0]?.message ?? "", message);
      match(found[0]?.fix ?? "", fix);
    });
  }

  const dropped: readonly [name: string, parts: string, use: string][] = [
    ["is spread on an element", "export const Icon = (props: JSX.IntrinsicElements[\"i\"]) => <i {...props} />;", '<Part render={<Icon />} title={"n" + n} />'],
    ["is taken by its name", "export const Icon = ({ title }: { title?: string }) => <i>{title ?? \"\"}</i>;", '<Part render={<Icon />} title={"n" + n} />'],
    ["is spread by a function that is given in place", "", '<Part render={({ children, ...rest }: any) => <i {...rest}>{children}</i>} class={"n" + n}>{n}</Part>'],
    ["is spread by a function that is given in place and takes its props whole", "const Rest = ({ children, ...rest }: Props) => <i {...rest}>{children}</i>;", '<Part render={(props: any) => <Rest {...props} />} class={"n" + n}>{n}</Part>'],
    ["is taken by its name in a function that is given in place", "", '<Part render={({ title, children }: any) => <i title={title}>{children}</i>} title={"n" + n}>{n}</Part>'],
    ["is taken by a function that is given in place to a part with an element around it", "export function Inside({ render, children, ...rest }: Props) { return <span><Slot of={render ?? <button type=\"button\" />} {...rest}>{children}</Slot></span>; }", '<Inside render={({ title, children }: Props) => <i title={title}>{children}</i>} title={"n" + n}>{n}</Inside>'],
    ["stands between the tags alone, beside a function that is given in place", "export function Inside({ render, children, ...rest }: Props) { return <span><Slot of={render ?? <button type=\"button\" />} {...rest}>{children}</Slot></span>; }", '<Inside render={({ title, children }: Props) => <i title={title}>{children}</i>}>{n}</Inside>'],
    ["is read of props that are taken whole", "export const Icon = (props: Props) => <i lang={props.lang} />;", '<Part render={<Icon />} lang={"n" + n} />'],
    ["is in props that are spread whole", "const Rest = ({ children, ...rest }: Props) => <i {...rest}>{children}</i>;\nexport const Icon = (props: Props) => <Rest {...props} />;", '<Part render={<Icon />} class={"n" + n}>{n}</Part>'],
    ["stands between the tags and is written in a branch", "export const Icon = ({ children, title }: Props) => <i>{title === \"x\" ? children : \"y\"}</i>;", "<Part render={<Icon />}>{n}</Part>"],
    ["stands between the tags in a row, where the given component has children of its own", "export const Icon = ({ children, ...rest }: Props) => <i {...rest}>{children}</i>;", "<ul>{rows.map((one) => <li key={one}><Part render={<Icon>mine</Icon>}><em>{n}</em></Part></li>)}</ul>"],
    ["stands between the tags, where the given component has children of its own", "export const Icon = ({ children, ...rest }: Props) => <i {...rest}>{children}</i>;", "<Part render={<Icon>mine</Icon>}><em>{n}</em></Part>"],
    ["stands beside fixed children that are not written", "export const Icon = ({ children, ...rest }: Props) => <i {...rest}>icon</i>;", '<Part render={<Icon />} class={"n" + n}>fixed</Part>'],
    ["goes to an element after `??` in no use", "export const Icon = () => <i />;\nexport const Late = ({ render, ...rest }: Props) => <Slot of={render ?? <Icon />} {...rest} />;", '<Late render={<b />} title={"n" + n} />'],
  ];
  for (const [name, parts, use] of dropped) {
    it(`builds where an attribute that follows state ${name}`, async () => {
      deepEqual(await built(siteOf(`${plain}\n${parts}\n${demo(use)}`, page("<parts.Demo />")), (_, diagnostics) => diagnostics), []);
    });
  }

  it("refuses a spread that holds what the part changes, where no use shows the script that name", async () => {
    const spread = { ...siteOf(live, ""), "src/pages/index.tsx": `import { Part } from "../parts.tsx";\nconst extra = { "aria-pressed": "true" as const, lang: "de" };\n${page(`<Part render={<a href="#x" {...extra} />}>a</Part>`)}\n` };
    await rejects(mainOf(spread), /src\/parts\.tsx:\d+:\d+: This `<Slot>` changes `aria-pressed` in the browser, and the element in `render` has `aria-pressed` of its own, which comes by a spread.*Write `aria-pressed=\{…\}` on the element/s);
    match(await mainOf({ ...spread, "src/pages/index.tsx": (spread["src/pages/index.tsx"] as string).replace(`"aria-pressed": "true" as const, `, "") }), /^<a [^>]*href="#x"[^>]* lang="de"/);
  });

  it("keeps an attribute of the default that the part changes", async () => {
    match(await mainOf(siteOf(live.replace(`<button type="button" />`, `<button type="button" aria-pressed="true" />`), page("<Part>a</Part>"))), /^<button [^>]*aria-pressed="true"[^>]* data-p="\[&quot;true&quot;\]"/);
  });

  it("refuses two defaults of one component that differ in what both change", async () => {
    const two = `export function Part({ render, children, ...rest }: Props) {
  let on = $state(false);
  return <p><Slot of={render ?? <b title="one" />} {...rest} title={String(on)} onClick={() => (on = !on)}>{children}</Slot><Slot of={render ?? <i title="two" />} {...rest} title={String(on)}>{children}</Slot></p>;
}`;
    await rejects(mainOf(siteOf(two, page("<Part>a</Part>"))), /changes `title` in the browser, and the element after `\?\?` has `title` of its own.*Write it on `<Slot>`/s);
  });

  it("writes the default of the one of two that a use returns", async () => {
    const two = `export function Part({ render, children, lang, ...rest }: Props) {
  let on = $state(false);
  return lang === "de" ? <Slot of={render ?? <b class="one" />} {...rest} class={on ? "on" : "off"} onClick={() => (on = !on)}>{children}</Slot> : <Slot of={render ?? <i class="two" />} {...rest} class={on ? "on" : "off"} onClick={() => (on = !on)}>{children}</Slot>;
}`;
    match(await mainOf(siteOf(two, page(`<Part lang="de">a</Part><Part>a</Part><Part render={<u class="own" />}>a</Part>`))), /^<b class="one off"[^>]* data-p="\[&quot;one&quot;\]">a<\/b><i class="two off"[^>]* data-p="\[&quot;two&quot;\]">a<\/i><u class="own off"[^>]* data-p="\[&quot;own&quot;\]">a<\/u>$/);
  });

  const either = `type Way = JSX.Element | ((props: any) => JSX.Element);
export const Either = ({ render, children, ...rest }: Omit<Props, "render"> & { render?: Way }) => typeof render === "function" ? render({ ...rest, children }) : <Slot of={render ?? <button type="button" />} {...rest}>{children}</Slot>;
export const Early = ({ render, children, ...rest }: Omit<Props, "render"> & { render?: Way }) => {
  if (typeof render === "function") return render({ ...rest, children });
  return <Slot of={render ?? <button type="button" />} {...rest}>{children}</Slot>;
};
export const Look = ({ render, children, ...rest }: Props) => <Slot of={render ?? <button type="button" />} {...rest} lang="en">{children}</Slot>;`;
  for (const name of ["Either", "Early"]) {
    it(`takes an element where the prop may hold a function too: ${name}`, async () => {
      equal(await mainOf(siteOf(either, page(`<parts.${name} render={<parts.${name} title="in" render={<parts.Look />} />}>a</${name}>`))), `<button title="in" lang="en" type="button">a</button>`);
      equal(await mainOf(siteOf(either, page(`<parts.${name} title="use" render={(props: object) => <i {...props} />}>a</${name}>`))), `<i title="use">a</i>`);
    });
  }

  it("refuses a function that is given as an attribute", async () => {
    await rejects(mainOf(siteOf(`export const Part = (props: object) => <b {...props} />;`, page(`<Part {...{ render: () => <i /> }} />`))), /src\/parts\.tsx:\d+:\d+: The spread on this `<b>` holds the attribute `render`\. An attribute is a text, and this is a function/);
    await rejects(mainOf(siteOf(`export const Part = ({ show }: { show: unknown }) => <b title={show as string} />;`, page(`<Part show={() => "a"} />`))), /The attribute `title` is given a function\. An attribute is a text, so call the function/);
  });

  for (const [name, use] of [["an element", `<Part render={<a title="b" href="/none/" />}>a</Part>`], ["a component", `<Part render={<parts.Look render={<a href="/none/" />} />}>a</Part>`]] as const) {
    it(`shows a link of ${name} where the use writes it`, async () => {
      const files = siteOf(`${plain}\nexport const Look = ({ render, children, ...rest }: Props) => <Slot of={render ?? <b />} {...rest} lang="en">{children}</Slot>;`, page(use));
      const [found, ...more] = await built(files, (root, diagnostics) => diagnostics.map(({ code, file, start, end }) => [code, file, readFileSync(`${root}/${file}`, "utf8").slice(start, end)]));
      deepEqual([found, more], [["SS2010", "src/pages/index.tsx", "href"], []]);
    });
  }

  it("checks no address that follows state, as on an element without `<Slot>`, and one that does not", async () => {
    const image = `type Image = JSX.IntrinsicElements["img"] & { render?: JSX.Element };
export const Spread = ({ render, ...rest }: Image) => <Slot of={render ?? <img alt="" />} {...rest} />;
export const Named = ({ render, src, ...rest }: Image) => <Slot of={render ?? <img alt="" />} {...rest} src={src} />;`;
    const using = (src: string): Record<string, string> => siteOf(`${image}
export function App() { let n = $state(0); return <div><button type="button" onClick={() => { n += 1; }}>{n}</button><Spread src={${src}} /><Named src={${src}} /></div>; }`, page("<App />"));
    const codes = async (src: string): Promise<string[]> => [...new Set(await built(using(src), (_, diagnostics) => diagnostics.map(({ code }) => code)))];
    deepEqual(await codes('n > 0 ? "/no/b.png" : "/no/a.png"'), []);
    deepEqual(await codes('"/no/a.png"'), ["SS2010"]);
  });

  it("says that `<Slot>` beside elements of the other kind needs a component of its own", async () => {
    const [found] = await built(siteOf(live, page(`<Part render={<input name="v" />} />`)), (_, diagnostics) => diagnostics);
    equal(found?.code, "SS1013");
    match(found?.fix ?? "", /^Give `<Slot of=\{render\}>` elements of one kind, and write a second component/);
  });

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

  describe("beside an element of its own", () => {
    const pill = (open: string, close: string): string => `import { type Children, Slot } from "statosphere";
type P = ${props} & { soft?: boolean };
export function Pill({ soft = false, disabled, render, children, ...props }: P) { return <${open} {...props} {...(soft ? { title: "a" } : {})} disabled={!soft && disabled}>{children}</${close}>; }`;
    const kit = `import { type Children, Slot } from "statosphere";
type P = Omit<${props}, "render"> & { render?: JSX.Element | ((props: any) => JSX.Element) };
export function Trigger({ render, children, ...rest }: P) { if (typeof render === "function") return render({ ...rest, children }); return <Slot of={render ?? <button />} {...rest}>{children}</Slot>; }
export const Outer = ({ render, children, ...rest }: P) => typeof render === "function" ? render({ ...rest, children }) : <Slot of={render ?? <button />} {...rest}>{children}</Slot>;`;
    const emitter = openEmitter(`given-elements-emit-${process.pid}`, {
      "slot/pill.tsx": pill('Slot of={render ?? <button type="button" />}', "Slot"),
      "host/pill.tsx": pill('button type="button"', "button").replace(", Slot", ""),
      ...Object.fromEntries(["slot", "host"].map((folder) => [`${folder}/page.tsx`, `import { Pill } from "./pill.tsx";
export function Live() { let off = $state(false); return <div><Pill disabled={off} onClick={() => (off = true)}>a</Pill></div>; }`])),
      "kit.tsx": kit,
      "page.tsx": `import { Outer, Trigger } from "./kit.tsx";
export function Demo() { let n = $state(0); return <main onClick={() => (n += 1)}><Outer render={<Trigger title={String(n)} />} lang={String(n)}>x</Outer></main>; }`,
      "function.tsx": `import { Trigger } from "./other.tsx";
export function Demo() { let n = $state(0); return <main onClick={() => (n += 1)}><Trigger lang={String(n)} render={(props: any) => <a {...props} lang={\`x-\${props.lang}\`} />}>x</Trigger></main>; }`,
      "other.tsx": kit,
    });
    after(() => emitter.close());

    it("sends no prop that no use gives state", () => {
      const [slot, host] = ["slot", "host"].map((folder) => {
        const { diagnostics, client } = emitter.emit(`${folder}/pill.tsx`);
        deepEqual(diagnostics, []);
        return client?.code.slice(client.code.indexOf("export function"));
      });
      match(slot ?? "", /JSON\.parse[^;]*;\n {2}\$receive\(\$root, \(\[disabled\]\)/);
      equal(slot, host);
    });

    // Closing the emitter also finds the names that a script reads and nothing declares.
    it("makes no script for a result that no use comes to, and stops a render that does", () => {
      const { diagnostics, server } = emitter.emit("kit.tsx");
      deepEqual(diagnostics, []);
      equal(server?.code.match(/\$which\(render, \[""\], /g)?.length, 2);
    });

    it("takes a function that reads what it gets", () => deepEqual(emitter.emit("function.tsx").diagnostics, []));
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

  it("lets a component stand twice on one element with itself on it, unless it has first values there", async () => {
    match(await mainOf(siteOf(live, page(`<Part render={<Part render={<Part render={<a href="#x" />} />} />}>a</Part>`))), /^<a [^>]*data-c="(\w+)"[^>]* data-b="\1 \w+"[^>]*>a<\/a>$/);
    const kept = live.replace("{ render,", "{ first = 1, render,").replace(": Props", ": Props & { first?: number }").replace("$state(false)", "$state(first > 1)");
    await rejects(mainOf(siteOf(kept, page(`<Part render={<Part first={2} render={<Part render={<a href="#x" />} />} />}>a</Part>`))), /`Part` stands on one element twice, and has first values or elements of its own there/);
  });

  it("asks a given element, and the one after `??`, for the prop that chooses its root", async () => {
    const parts = `const Room = $context<string>("");
export const Tip = ({ children }: { children?: Children }) => <Room.Provider value="">{children}</Room.Provider>;
export const Plain = ({ render, children, ...rest }: Props) => <Slot of={render ?? <button type="button" />} {...rest}>{children}</Slot>;
export function Tipped({ tip, ...rest }: Props & { tip?: string }) {
  if (!tip) return <Plain {...rest} />;
  return <Tip><Plain {...rest} /><i>{tip}</i></Tip>;
}
export const Bare = ({ render, children, ...rest }: Props) => <Slot of={render ?? <Tipped />} {...rest}>{children}</Slot>;
export const Spare = ({ render, children, ...rest }: Props) => <Slot of={render ?? <Tipped tip="spare" />} {...rest}>{children}</Slot>;`;
    const tipped = /^<section[^>]*><template data-c="(\w+)"[^>]*><\/template><template data-c="(\w+)" data-o="\1\d+"><\/template><button [^>]*data-c="\w+" data-o="\2\d+">a<\/button><i>\w+<\/i><\/section>$/;
    const shared = /^<section[^>]*><button [^>]*data-c="\w+"[^>]*>a<\/button><\/section>$/;
    for (const [use, expected] of [
      ['<parts.Plain onClick={() => (n += 1)} render={<parts.Tipped tip="given" />}>a</Plain>', tipped],
      ["<parts.Plain onClick={() => (n += 1)} render={<parts.Tipped />}>a</Plain>", shared],
      ["<parts.Bare onClick={() => (n += 1)}>a</Bare>", shared],
      ["<parts.Spare onClick={() => (n += 1)}>a</Spare>", tipped],
      ["<parts.Spare onClick={() => (n += 1)} render={<parts.Tipped />}>a</Spare>", shared],
    ] as const) match(await mainOf(siteOf(parts, `function Demo() { let n = $state(0); return <section title={String(n)}>${use}</section>; }\n${page("<Demo />")}`)), expected, use);
  });

  it("takes an attribute that follows state before the props, for a component too, and the build refuses props that hold it", async () => {
    const parts = `export const Room = $context<{ open: boolean }>({ open: false });
export const Bare = ({ render, ...rest }: { render?: JSX.Element; title?: string; "aria-expanded"?: boolean }) => <Slot of={render ?? <button type="button" />} {...rest} />;
export const Plain = ({ render, ...rest }: { render?: JSX.Element; title?: string; "aria-expanded"?: boolean }) => <Slot of={render ?? <button type="button" />} {...rest} />;
export function Trigger({ render, ...props }: { render?: JSX.Element; title?: string; "aria-expanded"?: boolean }) { const { open } = $use(Room); return <Slot of={render ?? <button type="button" />} aria-expanded={open} {...props} />; }
export function Fold({ of }: { of: JSX.Element }) { let open = $state(false); return <Room.Provider value={{ open }}><p><b onClick={() => (open = !open)} />{of}</p></Room.Provider>; }`;
    const around = (use: string): string => page(`<parts.Fold of={${use}} />`);
    match(await mainOf(siteOf(parts, around("<parts.Trigger render={<parts.Plain />} />"))), /<button [^>]*aria-expanded="false"/);
    const beside = (use: string): string => `function Demo() { let n = $state(0); return <p><b onClick={() => (n += 1)} /><parts.Plain aria-expanded={n > 1} render={<parts.Bare />} />${use}</p>; }\n${page("<parts.Fold of={<parts.Trigger render={<parts.Plain />} />} /><Demo />")}`;
    match(await mainOf(siteOf(parts, beside("<parts.Plain title={String(n)} render={<parts.Trigger render={<parts.Bare />} />} />"))), /<button [^>]*aria-expanded="false"[^>]*title="0"/);
    await rejects(mainOf(siteOf(parts, beside("<parts.Plain title={String(n)} render={<parts.Trigger aria-expanded={true} render={<parts.Bare />} />} />"))), /`Trigger` is given the attribute `aria-expanded`/);
    await rejects(mainOf(siteOf(parts, around("<parts.Trigger aria-expanded={true} render={<parts.Plain />} />"))), /of the route `\/` \(src\/pages\/index\.tsx\) failed: src\/parts\.tsx:\d+:\d+: `Trigger` is given the attribute `aria-expanded`\. .* Leave `aria-expanded` out where `<Trigger>` is used, or write it after the spread in `Trigger`\./);
  });

  it("refuses an attribute that another part adds where the given one writes it from state before the props", async () => {
    const parts = `export const Tip = ({ render, open, ...rest }: Props & { open?: boolean }) => <Slot of={render ?? <button type="button" />} data-state={open ? "open" : undefined} {...rest} />;
export const Bare = ({ render, ...rest }: Props) => <Slot of={render ?? <button type="button" />} data-kind="tip" {...rest} />;
export const Trigger = ({ render, active, ...rest }: Props & { active?: boolean }) => <Slot of={render ?? <button type="button" />} data-state={active ? "on" : undefined} {...rest} />;`;
    const around = (use: string): string => `function Demo() { let n = $state(1); return <p><b onClick={() => (n += 1)} />${use}</p>; }\n${page("<Demo />")}`;
    match(await mainOf(siteOf(parts, around("<parts.Bare render={<parts.Trigger active={n > 0} />} />"))), /<button [^>]*data-kind="tip"[^>]*data-state="on"|<button [^>]*data-state="on"[^>]*data-kind="tip"/);
    match(await mainOf(siteOf(parts, around("<parts.Tip render={<parts.Trigger active={n > 0} />} />"))), /<button [^>]*data-state="on"/);
    await rejects(mainOf(siteOf(parts, around("<parts.Tip open render={<parts.Trigger active={n > 0} />} />"))), /`Trigger` is given the attribute `data-state`\. Its `<button>` takes that attribute from state/);
  });

  it("builds a component that hands its props to a part and to a `<Slot>` of its own", async () => {
    const parts = `export const Button = ({ render, ...props }: Props) => <Slot of={render ?? <button type="button" />} {...props} />;
export const Twice = ({ render, title, ...rest }: Props) => <span><Button {...rest} title={title} /><Slot of={render ?? <button type="button" />} {...rest} /></span>;`;
    const demo = `function Demo() { let n = $state(0); return <p><b onClick={() => (n += 1)} /><parts.Button data-track={"s" + n} /><parts.Twice title={"t" + n} /></p>; }\n${page("<Demo />")}`;
    match(await mainOf(siteOf(parts, demo)), /<span[^>]*><button [^>]*title="t0"[^>]*><\/button><button type="button"><\/button><\/span>/);
  });

  it("reads a prop by a name in brackets, where no use gives it state", async () => {
    const parts = `export const Bar = ({ value, ...props }: { value: number; "aria-label"?: string; title?: string }) => <i lang={props["aria-label"] ? "a" : "b"} {...props} aria-valuenow={value} />;`;
    const around = (use: string): string => `function Demo() { let n = $state(0); return <p><b onClick={() => (n += 1)} />${use}</p>; }\n${page("<Demo />")}`;
    match(await mainOf(siteOf(parts, around('<parts.Bar value={n} title={String(n)} aria-label="x" />'))), /<i [^>]*lang="a"/);
    await built(siteOf(parts, around("<parts.Bar value={n} aria-label={String(n)} />")), (_, diagnostics) => ok(diagnostics.some(({ message }) => message.includes("A use of `props` other than"))));
  });

  it("takes a name for state only in the parts that a use gives state, however the parts are given to each other", () => {
    const emitter = openEmitter("given-still", {
      "src/parts.tsx": `import { type Children, Slot } from "statosphere";
type Props = ${props};
export const Button = ({ render, ...rest }: Props) => <Slot of={render ?? <button type="button" />} {...rest} />;
export const Tooltip = ({ render, ...rest }: Props) => <Slot of={render ?? <button type="button" />} lang="t" {...rest} />;
export const Dialog = ({ render, ...rest }: Props) => <Slot of={render ?? <button type="button" />} lang="d" {...rest} />;
export const Menu = ({ render, active, ...rest }: Props & { active?: boolean }) => <Slot of={render ?? <button type="button" />} data-active={active ? "" : undefined} {...rest} />;
export const Side = ({ tip, ...rest }: Props & { active?: boolean; tip?: string }) => { if (!tip) return <Menu {...rest} />; return <Tooltip render={<Menu {...rest} />} />; };
`,
      "src/page.tsx": `import { Button, Dialog, Side, Tooltip } from "./parts.tsx";
export default function Page() { let n = $state(0); return <main onClick={() => (n += 1)}>
<Button id={String(n)} /><Tooltip render={<Dialog render={<Button id="z" />} />} /><Side tip="a" active={n > 1} render={<Dialog id="q" />} /><Dialog render={<Button />} /><Side tip="a" render={<Tooltip render={<Button id="r" />} />} />
</main>; }
`,
    });
    try {
      const { model } = emitter.emit("src/parts.tsx");
      const found = (model?.components ?? []).filter(({ form }) => form === 0).map(({ name, receives }) => [name, receives.flatMap(({ prop, state, kept }) => (state === undefined || kept === true ? [] : [prop])).sort()]);
      deepEqual(Object.fromEntries(found.filter(([, names]) => names?.length !== 0)), { Button: ["id"], Tooltip: ["active/render"], Dialog: ["data-active"], Menu: ["active"], Side: ["active"] });
    } finally {
      emitter.close();
    }
  });

  it("takes no name for state in a part because another part gets a value of that name from a prop", () => {
    const emitter = openEmitter("given-made", {
      "src/parts.tsx": `import { Slot } from "statosphere";
type Props = { render?: JSX.Element; id?: string; "data-track"?: string };
export const Button = ({ render, ...rest }: Props) => <Slot of={render ?? <button type="button" />} {...rest} />;
export const Dialog = ({ render, ...rest }: Props) => <Slot of={render ?? <button type="button" />} lang="d" {...rest} />;
export const Popup = ({ render, ...rest }: Props) => <Slot of={render ?? <div />} {...rest} />;
export const Tip = ({ track, ...rest }: Props & { track?: string }) => <Popup {...rest} data-track={track} />;
`,
      "src/page.tsx": `import { Button, Dialog, Popup, Tip } from "./parts.tsx";
export default function Page() { let n = $state(0); return <main onClick={() => (n += 1)}><Tip track={String(n)} /><Popup id="p" render={<Button />} /><Dialog id={String(n)} render={<Button />} /></main>; }
`,
    });
    try {
      const { model } = emitter.emit("src/parts.tsx");
      const found = (model?.components ?? []).filter(({ form }) => form === 0).map(({ name, receives }) => [name, receives.map(({ prop, kept }) => (kept === true ? `${prop} kept` : prop)).sort()]);
      deepEqual(Object.fromEntries(found), { Button: ["id"], Dialog: ["id"], Popup: ["data-track", "id kept"], Tip: ["id kept", "track"] });
    } finally {
      emitter.close();
    }
  });

  it("says how to give a function that the compiler did not see", async () => {
    const parts = `type Given = (props: { id?: string }) => JSX.Element;
export const Part = ({ render, off, ...rest }: { render?: JSX.Element | Given; off?: boolean; id?: string }) => <Slot of={render ?? <button type="button" />} {...rest} title={off ? "a" : undefined} />;
const boxed = (lang: string): Given => (props) => <div {...props} lang={lang} />;
export function Live() { let off = $state(false); return <p><b onClick={() => (off = !off)} /><Part off={off} /></p>; }
export const Boxed = () => <Part render={boxed("fr")} />;`;
    const named = `${parts}\nconst Named: Given = (props) => <i {...props} />;\nexport const Both = () => <u><Part render={Named} /><Boxed /></u>;`;
    await rejects(mainOf(siteOf(parts, page('<parts.Live /><parts.Boxed />'))), /This tag holds a function that the compiler did not see where it is given\. .* Give it a function that is written at that place, .* Or give it an element\./);
    await rejects(mainOf(siteOf(named, page("<parts.Live /><parts.Both />"))), /This tag holds a component that no page .* It has seen "button", `Named`\. Give it a function that is written at that place/);
  });

  it("hands an element or a default of its own to a component that calls the prop by another name", async () => {
    const control = "export const Control = ({ of, ...rest }: { of: JSX.Element; class?: string; onClick?: (event: MouseEvent) => void }) => <Slot of={of} {...rest} />;";
    const chips = (from: string, given: string, rest: string): string => `${control}\nexport function Chips(${from}: { render?: JSX.Element; class?: string; onClick?: (event: MouseEvent) => void }) { return <Control of={${given} ?? <input />} ${rest} />; }`;
    for (const parts of [chips("{ render, ...rest }", "render", "{...rest}"), chips("all", "all.render", "class={all.class} onClick={all.onClick}")]) {
      equal(await mainOf(siteOf(parts, page('<parts.Chips class="use" />'))), '<input class="use">');
      equal(await mainOf(siteOf(parts, page('<parts.Chips class="use" render={<b title="own" />} />'))), '<b class="use" title="own"></b>');
      match(await mainOf(siteOf(parts, `function Demo() { let n = $state(0); return <section title={String(n)}><parts.Chips onClick={() => (n += 1)} /></section>; }\n${page("<Demo />")}`)), /<input [^>]*data-c="\w+"/);
    }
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

  describe("as the row of a list that state filters", () => {
    const rowOf = (row: string): string => `const all = [{ id: 1, name: "a" }];
export function Demo() { let text = $state(""); return <p><i onClick={() => (text = "b")} />{all.filter(({ name }) => name.includes(text)).map((one) => ${row})}</p>; }`;
    const found = (parts: string, row: string): Promise<{ code: string; message: string; fix: string | undefined }[]> =>
      built({ ...siteOf(`${parts}\n${rowOf(row)}`, ""), "src/pages/index.tsx": `import { Demo } from "../parts.tsx";\n${page("<Demo />")}` }, (_root, diagnostics) => diagnostics.map(({ code, message, fix }) => ({ code, message, fix })));
    const spare = `export function Part({ render = <button type="button" />, children, ...rest }: Props) { return <Slot of={render} {...rest}>{children}</Slot>; }`;

    for (const [name, parts, row] of [
      ["the element after `??`", plain, "<Part key={one.id}>x</Part>"],
      ["the element of the parameter", spare, "<Part key={one.id}>x</Part>"],
      ["the element that the row gives", plain, `<Part key={one.id} render={<a href="#x" />}>x</Part>`],
      ["an element inside it with `hidden`", plain, `<Part key={one.id}><b hidden="until-found">x</b></Part>`],
    ] as const) it(`takes ${name}`, async () => deepEqual(await found(parts, row), []));

    it("refuses a component in `render`, and names the prop", async () => {
      const [one, ...more] = await found(plain, "<Part key={one.id} render={<Part />}>x</Part>");
      deepEqual([one?.code, more], ["SS1300", []]);
      match(one?.message ?? "", /^A row of this list is the component `<Part>`, and `render` gives it something other than an element of HTML\./);
      match(one?.fix ?? "", /^Give it an element, `render=/);
    });

    for (const [name, parts, row] of [
      ["the row", plain, "<Part key={one.id} hidden>x</Part>"],
      ["the given element", plain, `<Part key={one.id} render={<a hidden="until-found" />}>x</Part>`],
      ["the element after `??`", plain.replace("<button ", "<button hidden "), "<Part key={one.id}>x</Part>"],
      ["the element of the parameter", spare.replace("<button ", "<button hidden "), "<Part key={one.id}>x</Part>"],
      ["`<Slot>`", plain.replace(" data-part", " hidden"), "<Part key={one.id}>x</Part>"],
    ] as const) it(`refuses \`hidden\` on ${name}`, async () => {
      const [one, ...more] = await found(parts, row);
      deepEqual([one?.code, more], ["SS1900", []]);
      match(one?.message ?? "", /^A `hidden` attribute on .*row of a projection/);
      match(one?.fix ?? "", /^Leave the row out in the list/);
    });

    it("refuses a spread on the given element", async () => {
      const [one] = await found(plain, "<Part key={one.id} render={<a {...one} />}>x</Part>");
      equal(one?.code, "SS1900");
      match(one?.message ?? "", /^A spread attribute on the element that `<Part>` gives `<Slot>`/);
    });
  });
});
