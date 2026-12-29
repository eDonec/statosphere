import { expect, test } from "@playwright/test";
import { build } from "../../src/build/index.ts";
import { startStaticServer } from "../../src/dev/static.ts";
import { openDev } from "../helpers/dev.ts";
import { devFiles } from "../helpers/dev-site.ts";
import { removeSite, writeSite } from "../helpers/site.ts";

// Each use is the only one of its site: with a second use that passes state, the component is compiled in another way.
const filesOf = (part: string, use: string): Readonly<Record<string, string>> => ({
  ...devFiles,
  "src/components/press.client.ts": `export default (root: HTMLElement): void => { root.dataset.pressed = "yes"; };
`,
  "src/components/part.tsx": `import { type Children, Slot } from "statosphere";
import press from "./press.client.ts";
export type Rest = { children?: Children } & Omit<JSX.IntrinsicElements["button"], "children">;
export function Part({ render, children, ...rest }: { render?: JSX.Element } & Rest) {
  let on = $state(false);
  return <Slot of={render ?? <button type="button" />} {...rest} ${part} onClick={(event) => { rest.onClick?.(event); on = !on; }}>{children}</Slot>;
}
const tone = "tone";
export function Base({ render, children, ...rest }: { render?: JSX.Element } & Rest) {
  let on = $state(false);
  return <Slot of={render ?? <button type="button" class={["base", tone]} title="base" style="top: 1px" />} {...rest} ${part} onClick={() => (on = !on)}>{children}</Slot>;
}
export function Early({ render = <button type="button" class="base" title="a &amp; b" />, children, ...rest }: { render?: JSX.Element } & Rest) {
  let on = $state(false);
  return <Slot of={render} {...rest} ${part} onClick={() => (on = !on)}>{children}</Slot>;
}
export const Hand = ({ render, children, ...rest }: { render?: JSX.Element } & Rest) => <Part render={render ?? <a href="#q" class="hand" />} {...rest}>{children}</Part>;
export const Next = ({ render, children, ...rest }: { render?: JSX.Element } & Rest) => <Hand render={render} {...rest}>{children}</Hand>;
export function Choice({ render, children, lang, ...rest }: { render?: JSX.Element } & Rest) {
  let on = $state(false);
  return lang === "never" ? <i>no</i> : <Slot of={render ?? <button type="button" />} {...rest} ${part} onClick={() => (on = !on)}>{children}</Slot>;
}
type Way = JSX.Element | ((props: any) => JSX.Element);
export const Either = ({ render, children, ...rest }: { render?: Way } & Rest) => typeof render === "function" ? render({ ...rest, children }) : <Slot of={render ?? <button type="button" />} {...rest}>{children}</Slot>;
export const Second = ({ render, children, ...rest }: { render?: JSX.Element } & Rest) => <Slot of={render ?? <button type="button" />} {...rest} class="second">{children}</Slot>;
export function Loose({ render, children, ...rest }: { render?: Way } & Rest) {
  let on = $state(false);
  return <Slot of={render ?? <button type="button" class="none" />} {...rest} ${part} onClick={(event) => { rest.onClick?.(event); (event.currentTarget as HTMLElement).lang += "p"; on = !on; }}>{children}</Slot>;
}
export function Pill({ soft = false, disabled, render, children, ...rest }: { render?: JSX.Element; soft?: boolean } & Rest) {
  return <Slot of={render ?? <button type="button" />} {...rest} {...(soft ? { use: press, title: "soft" } : {})} disabled={!soft && disabled}>{children}</Slot>;
}
export function Bare({ render, children, ...rest }: { render?: JSX.Element } & Rest) {
  return <Slot of={render ?? <b />} {...rest}>{children}</Slot>;
}
`,
  "src/components/demo.tsx": `import { Bare, Base, Choice, Early, Either, Hand, Loose, Next, Part, Pill, type Rest, Second } from "./part.tsx";
export const Look = ({ children, ...rest }: Rest) => <button type="button" {...rest}>{children}</button>;
export function Inner({ children, ...rest }: Rest) {
  let own = $state(0);
  return <button type="button" {...rest} tabindex={own} onClick={(event) => { rest.onClick?.(event); own += 1; }}>{children}</button>;
}
export function Demo() {
  let n = $state(0);
  const rows = [{ id: 1, look: "one" }, { id: 2, look: "two" }];
  return <section><i id="n" onClick={() => (n += 1)}>{n}</i><p>${use}</p>{rows.length > 2 && <><Bare /><Base /><Choice /><Early /><Either /><Hand /><Loose /><Next /><Pill /><Second /></>}</section>;
}
`,
  "src/pages/index.tsx": `import { Demo } from "../components/demo.tsx";
export default () => <main><Demo /></main>;
`,
});

type Attributes = Readonly<Record<string, string | null>>;

interface Case {
  // Whether the dev server is asked too.
  dev?: true;
  part?: string;
  use: string;
  // At the start, after a press on the element, and after a press elsewhere that changes the state of the use.
  start: Attributes;
  pressed: Attributes;
  moved?: Attributes;
}

const merged = `class={on ? "on" : "off"} title={on ? "on" : "off"} aria-expanded={on} style={on ? "color: red" : "color: blue"}`;
const text = (value: string): string => value.replace(/\s/g, "").replace(/^;|;$/g, "").replace(/;+/g, ";");

const cases: Readonly<Record<string, Case>> = {
  "fixed attributes of an element": {
    use: `<Part render={<a href="#x" class="own" title="mine" aria-expanded="true" style="top: 1px" />}>x</Part>`,
    start: { class: "own off", title: "mine", "aria-expanded": "true", style: "color:blue;top:1px" },
    pressed: { class: "own on", title: "mine", "aria-expanded": "true", style: "color:red;top:1px" },
  },
  "a fixed class alone": {
    part: `class={on ? "on" : "off"}`,
    use: `<Part render={<a href="#x" class="link" />}>x</Part>`,
    start: { class: "link off" },
    pressed: { class: "link on" },
  },
  "a fixed class beside class names in an object": {
    part: "class={{ on }}",
    use: `<Part render={<a href="#x" class="link" />}>x</Part>`,
    start: { class: "link" },
    pressed: { class: "link on" },
  },
  "fixed attributes of a component": {
    use: `<Part render={<Look class="own" title="mine" style="top: 1px" />}>x</Part>`,
    start: { class: "own off", title: "mine", style: "color:blue;top:1px" },
    pressed: { class: "own on", title: "mine", style: "color:red;top:1px" },
  },
  "fixed attributes in a server list": {
    use: `{rows.map((row) => <Part render={<a href="#x" class={row.look} title={row.look} />}>x</Part>)}`,
    start: { class: "one off", title: "one" },
    pressed: { class: "one on", title: "one" },
  },
  "a fixed style over an object": {
    part: `style={{ color: on ? "red" : "blue", "margin-top": "1px" }}`,
    use: `<Part render={<a href="#x" style="color: green" />}>x</Part>`,
    start: { style: "color:blue;margin-top:1px;color:green" },
    pressed: { style: "margin-top:1px;color:green" },
  },
  "a fixed object over an object": {
    part: `style={{ color: on ? "red" : "blue", "margin-top": "1px" }}`,
    use: `<Part render={<a href="#x" class={["a", "b"]} style={{ color: "green", top: "1px" }} />}>x</Part>`,
    start: { class: "a b", style: "color:blue;margin-top:1px;color:green;top:1px" },
    pressed: { class: "a b", style: "margin-top:1px;color:green;top:1px" },
  },
  "class names and a style in objects that follow state": {
    use: `<Part render={<a href="#x" class={{ base: true, hot: n > 0 }} style={{ top: n > 0 ? "2px" : "1px" }} />}>x</Part>`,
    start: { class: "base off", style: "color:blue;top:1px" },
    pressed: { class: "base on", style: "color:red;top:1px" },
    moved: { class: "base hot on", style: "color:red;top:2px" },
  },
  "class names in an array that follow state": {
    use: `<Part render={<a href="#x" class={["base", n > 0 && "hot"]} />}>x</Part>`,
    start: { class: "base off" },
    pressed: { class: "base on" },
    moved: { class: "base hot on" },
  },
  "objects that follow state, on a component": {
    use: `<Part render={<Look class={{ base: true, hot: n > 0 }} style={{ top: n > 0 ? "2px" : "1px" }} />}>x</Part>`,
    start: { class: "base off", style: "color:blue;top:1px" },
    pressed: { class: "base on", style: "color:red;top:1px" },
    moved: { class: "base hot on", style: "color:red;top:2px" },
  },
  "class names in an object given to the part": {
    use: `<Bare class={{ base: true, hot: n > 0 }} render={<a href="#x" />}>x</Bare>`,
    start: { class: "base" },
    pressed: { class: "base" },
    moved: { class: "hot base" },
  },
  "attributes of the element after `??`": {
    dev: true,
    use: `<Base>x</Base>`,
    start: { class: "base tone off", title: "base", style: "color:blue;top:1px" },
    pressed: { class: "base tone on", title: "base", style: "color:red;top:1px" },
  },
  "attributes of the element after `??`, beside a use that gives one": {
    use: `<Base>x</Base><Base render={<a href="#x" class="link" />}>y</Base>`,
    start: { class: "base tone off", title: "base", style: "color:blue;top:1px" },
    pressed: { class: "base tone on", title: "base", style: "color:red;top:1px" },
  },
  "attributes of the element after `??` in a use that changes them": {
    use: `<Base class={n > 0 ? "many" : "none"} title={String(n)}>x</Base>{n > 0 && <s><Base lang={String(n)}>y</Base></s>}<Base render={<a class={n > 0 ? "link" : undefined} />}>z</Base>`,
    start: { class: "base tone off", title: "base", style: "color:blue;top:1px" },
    pressed: { class: "base tone on", title: "base", style: "color:red;top:1px" },
  },
  "an own value that ends, in place of the one after `??`": {
    use: `<Base render={<a href="#x" class={n > 0 ? undefined : "link"} title={n > 0 ? undefined : "mine"} />}>x</Base>`,
    start: { class: "link off", title: "mine", style: "color:blue" },
    pressed: { class: "link on", title: "mine", style: "color:red" },
    moved: { class: "on", title: "on", style: "color:red" },
  },
  "a given element in place of one with attributes": {
    use: `<Base render={<a href="#x" class="link" />}>x</Base>`,
    start: { class: "link off", title: "off", style: "color:blue" },
    pressed: { class: "link on", title: "on", style: "color:red" },
  },
  "attributes of the element in the parameter": {
    use: `<Early>x</Early>`,
    start: { class: "base off", title: "a & b" },
    pressed: { class: "base on", title: "a & b" },
  },
  "attributes of the element that a component between has after `??`": {
    dev: true,
    use: `<Next>x</Next>`,
    start: { class: "hand off", title: "off" },
    pressed: { class: "hand on", title: "on" },
  },
  "a fixed class and style beside those that the use changes": {
    use: `<Bare render={<a href="#x" class="link" style="top: 1px" />} class={n > 0 ? "many" : "none"} style={{ color: n > 0 ? "red" : "blue" }} title={String(n)}>x</Bare>`,
    start: { class: "link none", style: "color:blue;top:1px", title: "0" },
    pressed: { class: "link none", title: "0" },
    moved: { class: "link many", style: "color:red;top:1px", title: "1" },
  },
  "a part given to itself": {
    use: `<Part render={<Part render={<a href="#x" class="in" title="in" />} />}>x</Part>`,
    start: { class: "in off", title: "in" },
    pressed: { class: "in on", title: "in" },
  },
  "a part given to itself, in another": {
    dev: true,
    use: `<Bare lang={n > 0 ? "de" : "en"} render={<Part render={<Part render={<a href="#x" class="in" />} />} />}>x</Bare>`,
    start: { class: "in off", lang: "en" },
    pressed: { class: "in on", lang: "en" },
    moved: { class: "in on", lang: "de" },
  },
  "a `<Slot>` that is the second result": {
    dev: true,
    use: `<Choice render={<a href="#x" class="in" />}>x</Choice>`,
    start: { class: "in off", title: "off" },
    pressed: { class: "in on", title: "on" },
  },
  "an element where the prop takes a function too": {
    dev: true,
    use: `<Either render={<a href="#x" class={n > 0 ? "many" : "none"} />} title={n > 0 ? "many" : "none"} onClick={() => (n += 1)}>x</Either>`,
    start: { class: "none", title: "none" },
    pressed: { class: "many", title: "many" },
  },
  "a component where the prop takes a function too": {
    dev: true,
    use: `<Either title="out" render={<Either lang="de" render={<Second />} />}>x</Either>`,
    start: { class: "second", title: "out", lang: "de", render: null },
    pressed: { class: "second", title: "out", lang: "de", render: null },
  },
  "a function": {
    dev: true,
    use: `<Loose render={(props: any) => <a href="#x" {...props} />}>x</Loose>`,
    start: { class: "off", title: "off", href: "#x", style: "color:blue" },
    pressed: { class: "on", title: "on", href: "#x", style: "color:red", lang: "p" },
  },
  "a function that joins what it gets, beside state of the use": {
    dev: true,
    use: `<Loose dir={n > 0 ? "rtl" : "ltr"} onClick={(event) => (event.currentTarget.lang += "u")} render={(props: any) => <a href="#x" {...props} class={\`link \${props.class}\`} onClick={(event) => { event.currentTarget.lang += "f"; props.onClick(event); }} />}>x</Loose>`,
    start: { class: "link off", title: "off", dir: "ltr" },
    pressed: { class: "link on", title: "on", dir: "ltr", lang: "fup" },
    moved: { class: "link on", title: "on", dir: "rtl", lang: "fup" },
  },
  "a function that gives a component with state of its own": {
    dev: true,
    use: `<Loose render={(props: any) => <Inner {...props} />}>x</Loose>`,
    start: { class: "off", title: "off", tabindex: "0" },
    pressed: { class: "on", title: "on", tabindex: "1" },
  },
  "a function in a given element": {
    dev: true,
    use: `<Bare hidden={n > 1} dir={n > 0 ? "rtl" : "ltr"} render={<Loose render={(props: any) => <a href="#x" {...props} />} />}>x</Bare>`,
    start: { class: "off", title: "off", dir: "ltr" },
    pressed: { class: "on", title: "on", dir: "ltr" },
    moved: { class: "on", title: "on", dir: "rtl" },
  },
  "a given element in a function": {
    dev: true,
    use: `<Loose render={(props: any) => <Bare {...props} render={<a href="#x" class="in" />} />}>x</Loose>`,
    start: { class: "in off", title: "off" },
    pressed: { class: "in on", title: "on" },
  },
  "a function with two results": {
    dev: true,
    use: `<Loose render={(props: any) => (rows.length > 9 ? <i {...props} /> : <a href="#x" {...props} />)}>x</Loose>`,
    start: { class: "off", title: "off", href: "#x" },
    pressed: { class: "on", title: "on", href: "#x" },
  },
  "a function with two results, by what it gets": {
    dev: true,
    use: `<Loose dir="rtl" render={(props: any) => (props.dir === "ltr" ? <i {...props} /> : <a href="#x" {...props} />)}>x</Loose>`,
    start: { class: "off", title: "off", href: "#x" },
    pressed: { class: "on", title: "on", href: "#x" },
  },
  "a function in a server list": {
    use: `{rows.map((row) => <Loose render={(props: any) => <a href="#x" {...props} data-look={row.look} />}>x</Loose>)}`,
    start: { class: "off", title: "off", "data-look": "one" },
    pressed: { class: "on", title: "on", "data-look": "one" },
  },
  "a spread that a condition fills, and a prop that no use gives state": {
    dev: true,
    use: `<Pill soft disabled={n > 0} render={<a href="#x" class="link" />}>x</Pill>`,
    start: { class: "link", title: "soft", disabled: null, "data-pressed": "yes" },
    pressed: { class: "link", title: "soft", disabled: null, "data-pressed": "yes" },
  },
  "a spread that a condition leaves empty": {
    use: `<Pill dir="rtl" render={<a href="#x" title="own" />} disabled={n > 0}>x</Pill>`,
    start: { dir: "rtl", title: "own", disabled: null, "data-pressed": null },
    pressed: { dir: "rtl", title: "own", disabled: null },
    moved: { dir: "rtl", title: "own", disabled: "" },
  },
  "values that are null": {
    use: `<Part render={<a href="#x" class={null} title={null} />}>x</Part>`,
    start: { class: "off", title: "off" },
    pressed: { class: "on", title: "on" },
  },
  "an element in an element": {
    use: `<Part render={<Bare class="mid" render={<a href="#x" class="in" title="in" />} />}>x</Part>`,
    start: { class: "in mid off", title: "in" },
    pressed: { class: "in mid on", title: "in" },
  },
};

for (const [name, { part = merged, use, start, pressed, moved, dev }] of Object.entries(cases)) for (const kind of dev ? ["build", "dev"] : ["build"]) {
  test(`${name}, as the one use of a site (${kind})`, async ({ page }, { workerIndex }) => {
    const site = `given-alone-${kind}-${process.pid}-${workerIndex}-${Object.keys(cases).indexOf(name)}`;
    const root = writeSite(site, filesOf(part, use));
    const problems: string[] = [];
    page.on("pageerror", ({ message }) => problems.push(message));
    try {
      if (kind === "build") expect((await build({ root })).diagnostics).toEqual([]);
      const server = kind === "dev" ? await openDev(root) : await startStaticServer({ root: `${root}/dist`, level: 1, port: 0 });
      try {
        const element = page.locator("p > *").first();
        const holds = (wanted: Attributes): Promise<void> => expect.poll(async () => {
          const found = await element.evaluate((node, names) => names.map((one) => [one, node.getAttribute(one)] as const), Object.keys(wanted));
          return Object.fromEntries(found.map(([one, value]) => [one, value === null ? null : one === "style" ? text(value) : one === "class" ? [...new Set(value.split(" "))].sort().join(" ") : value]));
        }).toEqual(Object.fromEntries(Object.entries(wanted).map(([one, value]) => [one, one === "class" && value !== null ? value.split(" ").sort().join(" ") : value])));
        await page.goto(server.url);
        await holds(start);
        await element.click();
        await holds(pressed);
        await page.locator("#n").click();
        await holds(moved ?? pressed);
        await page.locator("#n").click();
        expect(await page.locator("body").innerHTML()).not.toContain("[object");
      } finally {
        await server.close();
      }
    } finally {
      removeSite(site);
    }
    expect(problems).toEqual([]);
  });
}
