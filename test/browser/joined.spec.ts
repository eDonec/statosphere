import { join } from "node:path";
import { readFileSync } from "node:fs";
import { expect, type Page, test } from "@playwright/test";
import { build } from "../../src/build/index.ts";
import { startStaticServer, type StaticServer } from "../../src/dev/static.ts";
import { type DevProject, openDev } from "../helpers/dev.ts";
import { devFiles } from "../helpers/dev-site.ts";
import { removeSite, writeSite } from "../helpers/site.ts";

const parts = `import type { JSX } from "statosphere";

const loud = (text: string): string => [...text].map((one) => one.toUpperCase()).join("");

export function Loud({ value, onValue }: { value: string; onValue?: (value: string) => void }) {
  const shown = $derived(onValue ? loud(value) : \`\${loud(value)}!\`);
  return <label>{shown}<input aria-label="Loud" value={shown} title={shown} onInput={(event) => onValue?.(event.currentTarget.value)} /></label>;
}

export function Picks({ items, onPick }: { items: string[]; onPick?: (item: string) => void }) {
  return (
    <ul class="picks">
      {items.map((item) => <li key={item} onClick={() => onPick?.(item)}>{item}<b>{item.length}</b></li>)}
    </ul>
  );
}

export function Cell({ day, note, onPick }: { day: number; note?: string; onPick?: (day: number) => void }) {
  return <p class="cell" onClick={() => onPick?.(day)}>{day}<small>day</small>{note !== undefined && <i>{note}</i>}</p>;
}

export function Input({ class: name, ...props }: { class?: string } & Omit<JSX.IntrinsicElements["input"], "class">) {
  return <input class={name} {...props} />;
}

export function Lines({ lines, onOpen }: { lines: string[]; onOpen?: (line: string) => void }) {
  return <ol class="lines">{lines.map((line) => <li key={line}>{onOpen !== undefined ? <b>{line}</b> : <i>{line}</i>}</li>)}</ol>;
}

export function Press({ id, onPress }: { id: string; onPress?: (id: string) => void }) {
  return <button type="button" class="press" onClick={() => onPress?.(id)}>{id}</button>;
}

function Leaf({ onPress }: { onPress?: () => void }) {
  return <b class="leaf" onClick={onPress}>leaf</b>;
}

export function Gate({ shut, onPress }: { shut: boolean; onPress?: () => void }) {
  return <p title={String(shut)}><Leaf onPress={shut ? undefined : onPress} /></p>;
}

export function Demo() {
  let text = $state("a");
  let name = $state("");
  let items = $state(["one"]);
  let tone = $state<string | undefined>("red");
  let picked = $state("");
  return (
    <div class="demo">
      <Loud value={text} onValue={(value) => (text = value.toLowerCase())} />
      <p class="name">{name}<Input aria-label="Name" class={tone} title={tone} value={name} onInput={(event) => (name = event.currentTarget.value)} />{name.length}</p>
      <Picks items={items} onPick={(item) => (picked = item)} />
      {[1, 2].map((day) => <Cell day={day} note={tone} onPick={(at) => (picked = String(at))} />)}
      {items.map((item, index) => <Cell key={item} day={index} />)}
      <Lines lines={items} />
      <Press id={text} onPress={(id) => (picked = id)} />
      <Gate shut={items.length > 1} onPress={() => (picked = "leaf")} />
      <output>{picked}</output>
      <button type="button" class="change" onClick={() => { items = [...items, "three"]; tone = tone === undefined ? "red" : undefined; text += "b"; }}>Change</button>
    </div>
  );
}
`;

const site = {
  ...devFiles,
  "src/components/parts.tsx": parts,
  "src/pages/index.tsx": 'import { Demo } from "../components/parts";\nexport default function Page() {\n  return <main><Demo /><a href="/still/">Still</a></main>;\n}\n',
  "src/pages/still.tsx": 'import { Cell, Input, Lines, Loud, Picks } from "../components/parts";\nexport default function Page() {\n  return <main><Loud value="a" /><Picks items={["one", "two"]} /><Cell day={3} note="n" /><Cell day={4} /><Input aria-label="x" /><Lines lines={["l"]} /></main>;\n}\n',
};

for (const kind of ["build", "dev"] as const) {
  test.describe(`what several features share, in a ${kind}`, () => {
    const name = `joined-${kind}-${process.pid}`;
    const errors: string[] = [];
    let server: StaticServer | undefined;
    let dev: DevProject | undefined;
    let root = "";
    test.beforeAll(async () => {
      root = writeSite(name, site);
      if (kind === "dev") {
        dev = await openDev(root);
        return;
      }
      expect((await build({ root })).diagnostics).toEqual([]);
      server = await startStaticServer({ root: join(root, "dist"), level: 1, port: 0 });
    });
    test.afterAll(async () => {
      await dev?.close();
      await server?.close();
      removeSite(name);
    });
    test.beforeEach(({ page }) => {
      errors.length = 0;
      page.on("pageerror", ({ message }) => {
        if (!message.endsWith("/_stato/events due to access control checks.")) errors.push(message);
      });
    });
    test.afterEach(() => expect(errors).toEqual([]));

    const early = async (page: Page, act: () => Promise<void>): Promise<void> => {
      let release = (): void => undefined;
      const held = new Promise<void>((done) => {
        release = done;
      });
      await page.route(/\.js|\/components\/|\/@/, async (route) => {
        await held;
        await route.continue();
      });
      await page.goto(server?.url ?? dev?.url ?? "", { waitUntil: "commit" });
      await expect(page.locator("a")).toBeVisible();
      await act();
      release();
    };
    const textOf = (page: Page, selector: string): Promise<string | null> => page.locator(selector).first().evaluate((el) => el.textContent);

    test("text typed before the script stays where texts stand beside the control", async ({ page }) => {
      await early(page, async () => {
        await page.getByLabel("Name").fill("Ada");
        await page.getByLabel("Loud").fill("xy");
      });
      await expect.poll(() => textOf(page, ".name")).toBe("Ada3");
      await expect(page.getByLabel("Name")).toHaveValue("Ada");
      await expect(page.getByLabel("Loud")).toHaveValue("XY");
      await expect(page.getByLabel("Loud")).toHaveAttribute("title", "XY");
      expect(await textOf(page, "label")).toBe("XY");
      await page.getByLabel("Loud").pressSequentially("z");
      await expect(page.getByLabel("Loud")).toHaveValue("XYZ");
      await page.locator(".change").click();
      await expect(page.getByLabel("Loud")).toHaveValue("XYZB");
      expect(await textOf(page, "label")).toBe("XYZB");
      await expect(page.getByLabel("Name")).toHaveValue("Ada");
    });

    test("an attribute of a control in a spread goes and comes back, and the text of the control stays", async ({ page }) => {
      await page.goto(server?.url ?? dev?.url ?? "");
      const input = page.getByLabel("Name");
      await input.fill("Bo");
      await expect(input).toHaveAttribute("class", "red");
      await expect.poll(() => textOf(page, ".name")).toBe("Bo2");
      await page.locator(".change").click();
      await expect(input).not.toHaveAttribute("class");
      await expect(input).not.toHaveAttribute("title");
      await expect(input).toHaveValue("Bo");
      await page.locator(".change").click();
      await expect(input).toHaveAttribute("class", "red");
    });

    test("a handler given to one use of a component with a list is called from its rows", async ({ page }) => {
      await page.goto(server?.url ?? dev?.url ?? "");
      await page.locator(".picks li").first().click();
      await expect(page.locator("output")).toHaveText("one");
      await page.locator(".change").click();
      await page.locator(".picks li").nth(1).click();
      await expect(page.locator("output")).toHaveText("three");
      expect(await page.locator(".picks li").evaluateAll((rows) => rows.map((row) => row.innerHTML.replace(/ data-r="[^"]*"|<\/?span[^>]*>/g, "")))).toEqual(["one<b>3</b>", "three<b>5</b>"]);
      await expect(page.locator(".lines li > i")).toHaveText(["one", "three"]);
      await expect(page.locator(".lines b")).toHaveCount(0);
      await page.locator(".cell").nth(1).click();
      await expect(page.locator("output")).toHaveText("2");
      expect(await page.locator(".cell").allTextContents()).toEqual(["1day", "2day", "0day", "1day"]);
    });

    test("a handler reads the prop as it is after a change, in the component and in what it passes on", async ({ page }) => {
      await page.goto(server?.url ?? dev?.url ?? "");
      const output = page.locator("output");
      await page.locator(".press").click();
      await expect(output).toHaveText("a");
      await page.locator(".leaf").click();
      await expect(output).toHaveText("leaf");
      await page.locator(".change").click();
      await expect(page.locator(".press")).toHaveText("ab");
      await page.locator(".press").click();
      await expect(output).toHaveText("ab");
      await page.locator(".leaf").click();
      await expect(output).toHaveText("ab");
    });

    if (kind === "dev") return;
    test("a page that gives fixed values and no handler has no script and no marker", () => {
      const html = readFileSync(join(root, "dist/still/index.html"), "utf8");
      expect(html).not.toContain("<script");
      expect(/<main>(.*)<\/main>/s.exec(html)?.[1]).toBe(
        '<label><span>A!</span><input aria-label="Loud" value="A!" title="A!"></label><ul class="picks"><li><span>one</span><b>3</b></li><li><span>two</span><b>3</b></li></ul><p class="cell"><span>3</span><small>day</small><i>n</i></p><p class="cell"><span>4</span><small>day</small></p><input aria-label="x"><ol class="lines"><li><i>l</i></li></ol>',
      );
    });
  });
}
