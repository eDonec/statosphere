import { expect, test } from "@playwright/test";
import { build } from "../../src/build/index.ts";
import { startStaticServer } from "../../src/dev/static.ts";
import { openDev } from "../helpers/dev.ts";
import { devFiles } from "../helpers/dev-site.ts";
import { removeSite, writeSite } from "../helpers/site.ts";

// Each reader calculates on the field, which has no value where the build writes a template.
const readers: Readonly<Record<string, string>> = {
  text: "return <b>{ctx.q.toUpperCase()}</b>;",
  attribute: "return <b title={ctx.q.toUpperCase()}>{ctx.q}</b>;",
  derived: "const up = $derived(ctx.q.toUpperCase());\n  return <b>{up}</b>;",
  constant: "const up = ctx.q.toUpperCase();\n  return <b>{up}</b>;",
  pattern: "const { length } = ctx.q;\n  return <b>{length}</b>;",
  branch: "return <b>{ctx.q.length > 1 ? <i>{ctx.q.toUpperCase()}</i> : <u>{ctx.q.trim()}</u>}</b>;",
  part: "return <b><Word of={ctx.q.toUpperCase()} /></b>;",
  renamed: "const { q: own } = $use(Ctx);\n  return <b>{own.toUpperCase()}</b>;",
  defaulted: "const { q: own = 'none', more = 4 } = $use(Ctx);\n  return <b title={more > 4 ? own : undefined}>{own.toUpperCase()}</b>;",
  field: "const own = $use(Ctx).q;\n  return <b>{own.toUpperCase()}</b>;",
  length: "const own = $use(Ctx)?.q.length;\n  return <b>{own}</b>;",
  chain: "return <b><Two.Provider value={{ r: ctx.q.toUpperCase() }}><Deep /></Two.Provider></b>;",
};
const texts: Readonly<Record<string, (q: string) => string>> = { attribute: (q) => q, pattern: (q) => String(q.length), length: (q) => String(q.length), branch: (q) => (q.length > 1 ? q.toUpperCase() : q) };
const givers: Readonly<Record<string, (reader: string) => string>> = {
  inside: (reader) => `<p><Ctx.Provider value={{ q: v }}><${reader} /></Ctx.Provider></p>`,
  root: (reader) => `<Ctx.Provider value={{ q: v }}><p><${reader} /></p></Ctx.Provider>`,
  worked: (reader) => `<p><Ctx.Provider value={{ q: v.trim() }}><${reader} /></Ctx.Provider></p>`,
  taken: (reader) => `<p><Ctx.Provider value={{ q: made.in }}><${reader} /></Ctx.Provider></p>`,
  called: (reader) => `<p><Ctx.Provider value={{ q: made.join("") }}><${reader} /></Ctx.Provider></p>`,
  stored: (reader) => `<p><Ctx.Provider value={{ q: made.in.join("") }}><${reader} /></Ctx.Provider></p>`,
  owned: (reader) => `<p><Ctx.Provider value={{ q: made.in[0] ?? "" }}><${reader} /></Ctx.Provider></p>`,
  live: (reader) => `<p><Live.Provider value={{ q: v }}><${reader}Live /></Live.Provider></p>`,
};

// What a provider makes first, and reads into or calls in its value.
const bodies: Readonly<Record<string, string>> = {
  taken: "const made = $derived({ in: v });",
  called: 'const made = $derived([v, ""]);',
  stored: "const made = $derived({ in: [bag.text, v] });",
  owned: "let own = $state(0);\n  $client(() => { own = 1; });\n  const made = $derived({ in: [v, String(own)] });",
};

const capital = (name: string): string => name[0]?.toUpperCase() + name.slice(1);
// A plain constant follows only a context of the build.
const isRead = (giver: string, reader: string): boolean => giver !== "live" || !/^const .*\$use|^const \{/.test(readers[reader] ?? "") && reader !== "constant";
const cases = Object.keys(givers).flatMap((giver) => Object.keys(readers).filter((reader) => isRead(giver, reader)).map((reader) => ({ giver, reader, name: `${capital(giver)}${capital(reader)}` })));

const source = `export const bag = $store({ text: "" });
const Ctx = $context<{ q: string; more?: number }>({ q: "" });
const Live = $context.live<{ q: string }>();
const Two = $context<{ r: string }>({ r: "" });
function Word({ of }: { of: string }) { return <i>{of.trim()}</i>; }
function Deep() { const two = $use(Two); return <i>{two.r.trim()}</i>; }
${Object.entries(readers).flatMap(([name, body]) => [`function ${capital(name)}() {\n  const ctx = $use(Ctx);\n  ${body}\n}`, ...(isRead("live", name) ? [`function ${capital(name)}Live() {\n  const ctx = $use(Live);\n  ${body}\n}`] : [])]).join("\n")}
${cases.map(({ giver, reader, name }) => `function ${name}({ v }: { v: string }) {\n  ${bodies[giver] ?? ""}\n  return ${givers[giver]?.(capital(reader))};\n}`).join("\n")}
${Object.keys(readers).map((name) => `function Here${capital(name)}({ item }: { item: { n: string } | null }) { return <div id="here${capital(name)}">{item && <p><Ctx.Provider value={{ q: item.n }}><${capital(name)} /></Ctx.Provider></p>}</div>; }`).join("\n")}
export function App() {
  let word = $state("ab");
  let rows = $state<{ id: number }[]>([]);
  let item = $state<{ n: string } | null>(null);
  return (
    <section>
      <button id="open" onClick={() => { rows = [{ id: 1 }]; item = { n: "ab" }; }}>open</button>
      <button id="change" onClick={() => { word = "c"; item = { n: "c" }; rows = [...rows, { id: 2 }]; }}>change</button>
      ${cases.map(({ name }) => `<div id="row${name}">{rows.map((row) => <${name} key={row.id} v={word} />)}</div>\n      <div id="side${name}">{item && <${name} v={item.n} />}</div>`).join("\n      ")}
      ${Object.keys(readers).map((name) => `<Here${capital(name)} item={item} />`).join("\n      ")}
    </section>
  );
}
`;

for (const kind of ["build", "dev"] as const) test.describe(kind, () => {
  let root: string;
  let server: { url: string; close: () => Promise<void> };

  test.beforeAll(async () => {
    root = writeSite(`browser-context-late-${kind}`, { ...devFiles, "src/components/app.tsx": source, "src/pages/index.tsx": 'import { App } from "../components/app.tsx";\nexport default () => <main><App /></main>;\n' });
    if (kind === "dev") {
      server = await openDev(root);
      return;
    }
    const { diagnostics } = await build({ root });
    expect(diagnostics.filter(({ severity }) => severity === "error")).toEqual([]);
    server = await startStaticServer({ root: `${root}/dist`, level: 1, port: 0 });
  });

  test.afterAll(async () => {
    await server?.close();
    removeSite(`browser-context-late-${kind}`);
  });

  test("a reader calculates on a field that has a value only once its row or its side is there", async ({ page }) => {
    const errors: string[] = [];
    page.on("pageerror", ({ message }) => errors.push(message));
    await page.goto(server.url);
    const read = (): Promise<Record<string, string>> => page.evaluate(`Object.fromEntries([...document.querySelectorAll("section > div")].map((element) => [element.id, [...element.querySelectorAll("b")].map((b) => (b.getAttribute("title") ?? "") + b.textContent).join("|")]))`);
    const wanted = (q: string, count: number): Record<string, string> => {
      const shown = (reader: string): string => `${reader === "attribute" ? q.toUpperCase() : ""}${(texts[reader] ?? ((text) => text.toUpperCase()))(q)}`;
      return Object.fromEntries([
        ...cases.flatMap(({ name, reader }) => [[`row${name}`, Array.from({ length: count }, () => shown(reader)).join("|")], [`side${name}`, count === 0 ? "" : shown(reader)]]),
        ...Object.keys(readers).map((reader) => [`here${capital(reader)}`, count === 0 ? "" : shown(reader)]),
      ]);
    };
    expect(await read()).toEqual(wanted("ab", 0));
    await page.locator("#open").click();
    await expect.poll(read).toEqual(wanted("ab", 1));
    await page.locator("#change").click();
    await expect.poll(read).toEqual(wanted("c", 2));
    expect(errors).toEqual([]);
  });
});
