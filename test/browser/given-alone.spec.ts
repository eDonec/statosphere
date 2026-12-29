import { expect, test } from "@playwright/test";
import { build } from "../../src/build/index.ts";
import { startStaticServer } from "../../src/dev/static.ts";
import { devFiles } from "../helpers/dev-site.ts";
import { removeSite, writeSite } from "../helpers/site.ts";

// Each use is the only one of its site: with a second use that passes state, the component is compiled in another way.
const filesOf = (part: string, use: string): Readonly<Record<string, string>> => ({
  ...devFiles,
  "src/components/part.tsx": `import { type Children, Slot } from "statosphere";
export type Rest = { children?: Children } & Omit<JSX.IntrinsicElements["button"], "children">;
export function Part({ render, children, ...rest }: { render?: JSX.Element } & Rest) {
  let on = $state(false);
  return <Slot of={render ?? <button type="button" />} {...rest} ${part} onClick={(event) => { rest.onClick?.(event); on = !on; }}>{children}</Slot>;
}
export function Bare({ render, children, ...rest }: { render?: JSX.Element } & Rest) {
  return <Slot of={render ?? <b />} {...rest}>{children}</Slot>;
}
`,
  "src/components/demo.tsx": `import { Bare, Part, type Rest } from "./part.tsx";
export const Look = ({ children, ...rest }: Rest) => <button type="button" {...rest}>{children}</button>;
export function Demo() {
  let n = $state(0);
  const rows = [{ id: 1, look: "one" }, { id: 2, look: "two" }];
  return <section><i id="n" onClick={() => (n += 1)}>{n}</i><p>${use}</p>{rows.length > 2 && <Bare />}</section>;
}
`,
  "src/pages/index.tsx": `import { Demo } from "../components/demo.tsx";
export default () => <main><Demo /></main>;
`,
});

type Attributes = Readonly<Record<string, string | null>>;

interface Case {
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

for (const [name, { part = merged, use, start, pressed, moved }] of Object.entries(cases)) {
  test(`${name}, as the one use of a site`, async ({ page }, { workerIndex }) => {
    const site = `given-alone-${process.pid}-${workerIndex}-${Object.keys(cases).indexOf(name)}`;
    const root = writeSite(site, filesOf(part, use));
    const problems: string[] = [];
    page.on("pageerror", ({ message }) => problems.push(message));
    try {
      expect((await build({ root })).diagnostics).toEqual([]);
      const server = await startStaticServer({ root: `${root}/dist`, level: 1, port: 0 });
      try {
        const element = page.locator("p > *").first();
        const holds = (wanted: Attributes): Promise<void> => expect.poll(async () => {
          const found = await element.evaluate((node, names) => names.map((one) => [one, node.getAttribute(one)] as const), Object.keys(wanted));
          return Object.fromEntries(found.map(([one, value]) => [one, value === null ? null : one === "style" ? text(value) : one === "class" ? value.split(" ").sort().join(" ") : value]));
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
