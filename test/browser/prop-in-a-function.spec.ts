import { expect, test } from "@playwright/test";
import { build } from "../../src/build/index.ts";
import { startStaticServer } from "../../src/dev/static.ts";
import { openDev } from "../helpers/dev.ts";
import { devFiles } from "../helpers/dev-site.ts";
import { removeSite, writeSite } from "../helpers/site.ts";

const both = "{ value: string; k: string }";
const upper = "const label = () => value.toUpperCase();";
const p = "<p data-out={k} title={label()}>{label()}</p>";
const labelled = (body: string, result = p): string => `({ value, k }: ${both}) => { ${body} return ${result}; }`;

// Each shows the value it is given in capitals, through a function of its own.
const forms: Readonly<Record<string, string>> = {
  Declared: labelled("function label() { return value.toUpperCase(); }"),
  Constant: labelled(upper),
  Text: labelled(upper, "<p data-out={k}>{label()}</p>"),
  Attribute: labelled(upper, "<p data-out={k} title={label()}>x</p>"),
  Mutual: labelled("function label(n = 0): string { return n > 2 ? value.toUpperCase() : other(n); } function other(n: number): string { return label(n + 1); }"),
  Fallback: `({ value = "z", k }: { value?: string; k: string }) => { ${upper} return ${p}; }`,
  Renamed: `({ value: own, k }: ${both}) => { const label = () => own.toUpperCase(); return ${p}; }`,
  Whole: `(props: ${both}) => { const label = () => props.value.toUpperCase(); return <p data-out={props.k} title={label()}>{label()}</p>; }`,
  Rest: `({ k, ...rest }: ${both}) => { const label = () => rest.value.toUpperCase(); return ${p}; }`,
  Field: `({ k }: ${both}) => { const c = $use(Ctx); const label = () => c.size.toUpperCase(); return ${p}; }`,
  Handler: labelled(upper, "<p data-out={k} title={label()} onClick={(event) => (event.currentTarget.lang = label())}>{label()}</p>"),
  Effect: labelled(`const at = $ref<HTMLParagraphElement>(); ${upper} $effect(() => { at.lang = label(); });`, "<p ref={at} data-out={k} title={label()}>{label()}</p>"),
  Derived: labelled(`${upper} const all = $derived(label());`, "<p data-out={k} title={all}>{all}</p>"),
  Side: labelled(upper, '<p data-out={k} title={label()}>{value.length > 1 ? <b>{label()}</b> : <i>{label()}</i>}</p>'),
  Branch: labelled(upper, "<p data-out={k}>{value.length > 1 ? <b>{label()}</b> : <i>{label()}</i>}</p>"),
  Mixed: labelled(upper, '<p data-out={k} title={label()} lang={value}>{label()}</p>'),
};
const names = Object.keys(forms);
const each = (k: string, given = "v"): string => names.map((name) => `<${name} value={${given}} k=${k} />`).join("");

const source = `const Ctx = $context({ size: "" });
${names.map((name) => `const ${name} = ${forms[name]};`).join("\n")}
function List() {
  let v = $state("a");
  let rows = $state([1]);
  return <section><button type="button" onClick={() => { v += "b"; rows = [...rows, rows.length + 1]; }}>step</button><Ctx.Provider value={{ size: v }}>
    <div id="plain">${each('"a"')}</div>
    <div id="side">{v.length > 1 && <div>${each('"s"')}</div>}</div>
    <div id="rows">{rows.map((row) => <div key={row}>${names.filter((name) => name !== "Field").map((name) => `<${name} value={v + row} k={String(row)} />`).join("")}</div>)}</div>
  </Ctx.Provider></section>;
}
export default () => <main><List /></main>;
`;

for (const kind of ["build", "dev"] as const) {
  test(`a function of a component reads the prop that a delivery brings (${kind})`, async ({ page }) => {
    const site = `prop-in-a-function-${kind}-${process.pid}-${test.info().project.name}`;
    const root = writeSite(site, { ...devFiles, "src/pages/index.tsx": source });
    const errors: string[] = [];
    page.on("pageerror", ({ message }) => errors.push(message));
    if (kind === "build") expect((await build({ root })).diagnostics).toEqual([]);
    const server = kind === "dev" ? await openDev(root) : await startStaticServer({ root: `${root}/dist`, level: 1, port: 0 });
    const shown = (at: string) => page.locator(`${at} [data-out]`).evaluateAll((all) => all.map((node) => `${node.title || node.textContent} ${node.title === "" || node.textContent === "x" ? "" : node.textContent}`.trim()));
    const twice = (name: string, text: string): string => (["Text", "Attribute", "Branch"].includes(name) ? text : `${text} ${text}`);
    try {
      await page.goto(new URL("/", server.url).href);
      await expect(page.locator("section")).toHaveAttribute("data-enhanced", "");
      for (const v of ["A", "AB", "ABB"]) {
        if (v !== "A") await page.getByRole("button", { name: "step" }).click();
        const rows = Array.from({ length: v.length }, (_, at) => at + 1);
        await expect.poll(() => shown("#plain")).toEqual(names.map((name) => twice(name, v)));
        expect(await shown("#side")).toEqual(v === "A" ? [] : names.map((name) => twice(name, v)));
        expect(await shown("#rows")).toEqual(rows.flatMap((row) => names.filter((name) => name !== "Field").map((name) => twice(name, `${v}${row}`))));
        const handled = page.locator("#plain [data-out]").nth(names.indexOf("Handler"));
        await handled.click();
        await expect(handled).toHaveAttribute("lang", v);
        await expect(page.locator("#plain [data-out]").nth(names.indexOf("Effect"))).toHaveAttribute("lang", v);
      }
      expect(errors).toEqual([]);
    } finally {
      await server.close();
      removeSite(site);
    }
  });
}
