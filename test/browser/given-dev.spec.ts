import { expect, type Page, test } from "@playwright/test";
import { type DevProject, openDev } from "../helpers/dev.ts";
import { devFiles } from "../helpers/dev-site.ts";
import { removeSite, writeSite } from "../helpers/site.ts";

const files: Readonly<Record<string, string>> = {
  ...devFiles,
  "src/kit.tsx": `import { type Children, Slot } from "statosphere";
type Rest = { render?: JSX.Element; children?: Children } & Omit<JSX.IntrinsicElements["button"], "children">;
export function Button({ look = "plain", children, ...rest }: Omit<Rest, "render"> & { look?: string }) { return <button type="button" data-look={look} {...rest}>{children}</button>; }
export function Toggle({ render, children, ...rest }: Rest) {
  let on = $state(false);
  return <Slot of={render ?? <button type="button" />} {...rest} aria-pressed={on} onClick={() => (on = !on)}>{children}</Slot>;
}
`,
  "src/demo.tsx": `import { Button, Toggle } from "./kit.tsx";
export function Demo() {
  let n = $state(0);
  return <section><button type="button" id="add" onClick={() => (n += 1)}>add</button><output>{n}</output><Toggle id="own" render={<Button look="outline" />}>toggle</Toggle></section>;
}
`,
  "src/pages/index.tsx": `import { Demo } from "../demo.tsx";
import { Button, Toggle } from "../kit.tsx";
export default () => <main><Demo /><p><Toggle id="beside" render={<Button />}>beside</Toggle></p></main>;
`,
};

const site = `given-dev-${process.pid}`;
let project: DevProject;
let problems: string[] = [];

test.beforeEach(async ({ page }) => {
  problems = [];
  page.on("pageerror", ({ message }) => problems.push(message));
  project = await openDev(writeSite(site, files));
  await page.goto(project.url);
});
test.afterEach(async () => {
  await project.close();
  removeSite(site);
  expect(problems).toEqual([]);
});

const pressed = async (page: Page, place: string, tag: string): Promise<void> => {
  const element = page.locator(place);
  await expect(element).toHaveJSProperty("tagName", tag);
  const before = await element.getAttribute("aria-pressed");
  await element.click();
  await expect(element).toHaveAttribute("aria-pressed", before === "true" ? "false" : "true");
};

const html = async (from: DevProject): Promise<string> => {
  const text = await (await fetch(from.url)).text();
  return (/<main>.*<\/main>/s.exec(text)?.[0] ?? text).replaceAll(/data-v="[^"]*"/g, "");
};

const asFresh = async (): Promise<void> => {
  const fresh = await openDev(project.root);
  try {
    expect(await html(project)).toBe(await html(fresh));
  } finally {
    await fresh.close();
  }
};

test("edits of a given element reach the page, whatever it was before and is after", async ({ page }) => {
  const own = page.locator("#own");
  await pressed(page, "#own", "BUTTON");
  const steps: readonly [from: string, to: string, tag: string, attribute: string, value: string][] = [
    [`<Button look="outline" />`, `<Button look="ghost" />`, "BUTTON", "data-look", "ghost"],
    [`<Button look="ghost" />`, `<Button look="ghost" title={\`n \${n}\`} />`, "BUTTON", "title", "n 0"],
    ["<Button look=\"ghost\" title={`n ${n}`} />", "<a href=\"#a\" title={`now ${n}`} onClick={() => (n += 1)} />", "A", "title", "now 0"],
    ["<a href=\"#a\" title={`now ${n}`} onClick={() => (n += 1)} />", `<a href="#a" class="still" />`, "A", "class", "still"],
    [` render={<a href="#a" class="still" />}`, ` title="none"`, "BUTTON", "title", "none"],
  ];
  for (const [from, to, tag, attribute, value] of steps) {
    project.edit("src/demo.tsx", from, to);
    await expect(own).toHaveAttribute(attribute, value);
    await asFresh();
    await pressed(page, "#own", tag);
    await pressed(page, "#beside", "BUTTON");
  }
});

test("an edit of the part and one of the component given to it reach each element", async ({ page }) => {
  project.edit("src/kit.tsx", "aria-pressed={on} onClick", "aria-pressed={on} data-part=\"new\" onClick");
  for (const place of ["#own", "#beside"]) await expect(page.locator(place)).toHaveAttribute("data-part", "new");
  project.edit("src/kit.tsx", "data-look={look} {", "data-look={`my ${look}`} {");
  await expect(page.locator("#own")).toHaveAttribute("data-look", "my outline");
  await asFresh();
  await pressed(page, "#own", "BUTTON");
  await pressed(page, "#beside", "BUTTON");
});

test("an element that is refused shows why, and its correction clears it", async ({ page }) => {
  const good = `<Button look="outline" />`;
  project.edit("src/demo.tsx", good, `n > 0 ? ${good} : <b />`);
  await expect(page.locator("stato-overlay .errors")).toContainText("SS1900");
  project.edit("src/demo.tsx", `n > 0 ? ${good} : <b />`, good);
  await expect(page.locator("stato-overlay .errors")).toHaveCount(0);
  await asFresh();
  await pressed(page, "#own", "BUTTON");
});
