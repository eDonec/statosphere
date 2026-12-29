import { expect, test } from "@playwright/test";
import { build } from "../../src/build/index.ts";
import { startStaticServer } from "../../src/dev/static.ts";
import { devFiles } from "../helpers/dev-site.ts";
import { removeSite, writeSite } from "../helpers/site.ts";

const written = "value={text} onInput={(event) => { text = event.currentTarget.value; }}";
const uses: Readonly<Record<string, string>> = {
  Spare: `<Field ${written} />`,
  Given: `<Field render={<input class="own" />} ${written} />`,
  Whole: `<Field render={<input ${written} />} />`,
  Parted: '<Field render={<input value={text} />} onInput={(event) => { text = event.currentTarget.value; }} />',
  Through: `<Wrap render={<input />} ${written} />`,
  Inside: `<Field render={<Field render={<input />} />} ${written} />`,
  Made: `<Make render={(props) => <input {...props} />} ${written} />`,
};
const names = Object.keys(uses);

const files: Readonly<Record<string, string>> = {
  ...devFiles,
  "src/components/field.tsx": `import { Slot } from "statosphere";
type Own = JSX.IntrinsicElements["input"];
type Given = Own & { render?: JSX.Element };
export function Field({ render, ...rest }: Given) {
  return <Slot of={render ?? <input />} {...rest} />;
}
export const Wrap = (props: Given) => <Field lang="en" {...props} />;
export function Make({ render, ...rest }: Own & { render: (props: Own) => JSX.Element }) {
  return render({ ...rest });
}
${names.map((name) => `export function ${name}() {
  let text = $state("a");
  return <p id="${name}">${uses[name]}<b>{text}</b></p>;
}`).join("\n")}
`,
  "src/pages/index.tsx": `import { ${names.join(", ")} } from "../components/field.tsx";\nexport default () => <main>${names.map((name) => `<${name} />`).join("")}</main>;\n`,
};

test("what is typed before the script reaches the handler of a control that a use gives", async ({ page }) => {
  const name = `early-slot-${process.pid}`;
  const root = writeSite(name, files);
  const errors: string[] = [];
  page.on("pageerror", ({ message }) => errors.push(message));
  expect((await build({ root })).diagnostics.filter(({ severity }) => severity === "error")).toEqual([]);
  const server = await startStaticServer({ root: `${root}/dist`, level: 1, port: 0 });
  let release = (): void => {};
  const held = new Promise<void>((done) => {
    release = done;
  });
  try {
    await page.route(/\.js/, async (route) => {
      await held;
      await route.continue();
    });
    await page.goto(server.url, { waitUntil: "commit" });
    for (const each of names) await page.locator(`#${each} input`).fill(`typed ${each}`);
    release();
    for (const each of names) {
      await expect(page.locator(`#${each} b`), each).toHaveText(`typed ${each}`);
      await expect(page.locator(`#${each} input`), each).toHaveValue(`typed ${each}`);
      await page.locator(`#${each} input`).fill("later");
      await expect(page.locator(`#${each} b`), each).toHaveText("later");
    }
    expect(errors).toEqual([]);
  } finally {
    release();
    await server.close();
    removeSite(name);
  }
});
