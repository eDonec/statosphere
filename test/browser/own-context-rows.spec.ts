import { expect, test } from "@playwright/test";
import { build } from "../../src/build/index.ts";
import { startStaticServer, type StaticServer } from "../../src/dev/static.ts";
import { devFiles } from "../helpers/dev-site.ts";
import { removeSite, writeSite } from "../helpers/site.ts";

const site = `own-context-rows-${process.pid}`;
let server: StaticServer;

const files: Readonly<Record<string, string>> = {
  ...devFiles,
  "src/components/up.tsx": `const Up = $context.live<{ n: number; name: string }>();

function Cell({ text }: { text: string }) {
  let on = $state(0);
  const up = $use(Up);
  return <p class="cell"><button type="button" onClick={() => (on += 1)}>{on}</button><b>{\`\${text} \${up.name} \${up.n}\`}</b></p>;
}

export function Rows({ name }: { name: string }) {
  let rows = $state([{ id: "a", parts: ["x"] }, { id: "b", parts: [] as string[] }]);
  return (
    <div class={name}>
      <button type="button" class="add" onClick={() => (rows = [...rows, { id: "c", parts: ["y"] }])}>Add</button>
      <Up.Provider value={{ n: rows.length, name }}>
        <ul>{rows.map((row) => <li key={row.id}><Cell text={row.id} />{row.parts.map((part) => <div key={part}><Cell text={part} /></div>)}</li>)}</ul>
      </Up.Provider>
    </div>
  );
}

export function Outer() {
  return <Up.Provider value={{ n: 0, name: "far" }}><section><Rows name="near" /><Rows name="next" /></section></Up.Provider>;
}
`,
  "src/pages/index.tsx": `import { Outer, Rows } from "../components/up.tsx";
export default () => <main><Rows name="alone" /><Outer /></main>;
`,
};

test.beforeAll(async () => {
  const root = writeSite(site, files);
  const result = await build({ root });
  if (!result.ok) throw new Error(result.diagnostics.map(({ message }) => message).join("\n"));
  server = await startStaticServer({ root: `${root}/dist`, level: 1, port: 0 });
});
test.afterAll(async () => {
  await server.close();
  removeSite(site);
});

for (const name of ["alone", "near", "next"]) {
  test(`a component in a row reads the context that the component with the list provides: ${name}`, async ({ page }) => {
    const errors: string[] = [];
    page.on("pageerror", ({ message }) => errors.push(message));
    await page.goto(server.url);
    const cells = page.locator(`.${name} .cell`);
    await expect(cells).toHaveText([`0a ${name} 2`, `0x ${name} 2`, `0b ${name} 2`]);
    await page.locator(`.${name} .add`).click();
    await expect(cells).toHaveText([`0a ${name} 3`, `0x ${name} 3`, `0b ${name} 3`, `0c ${name} 3`, `0y ${name} 3`]);
    await cells.last().locator("button").click();
    await expect(cells.last()).toHaveText(`1y ${name} 3`);
    expect(errors).toEqual([]);
  });
}
