import { expect, type Locator, type Page, test } from "@playwright/test";
import { build } from "../../src/build/index.ts";
import { startStaticServer, type StaticServer } from "../../src/dev/static.ts";
import { devFiles } from "../helpers/dev-site.ts";
import { removeSite, writeSite } from "../helpers/site.ts";

const files: Readonly<Record<string, string>> = {
  ...devFiles,
  "src/start.ts": "export const from = (text: string): string => text.toUpperCase();\n",
  "src/components/parts.tsx": `import { from } from "../start.ts";

export function Money({ cents, note = "" }: { cents: number; note?: string }) {
  const text = $derived(\`EUR \${cents}\`);
  return <span class="money" title={note}>{\`\${text}/\${text.length}\`}</span>;
}

export function Note(props: { name: string; cents: number }) {
  let open = $state(false);
  let first = $state(from(props.name));
  let text = $state("");
  const add = async () => {
    first += "!";
    await Promise.resolve();
    first += "?";
  };
  return (
    <div class="note">
      <button type="button" class="toggle" aria-expanded={open} onClick={() => (open = !open)}>{props.name}</button>
      <button type="button" class="add" onClick={add}>Add</button>
      <input value={text} onInput={(e) => (text = e.currentTarget.value)} />
      <p hidden={!open}>{\`\${first} \${props.cents} \${text}\`}</p>
    </div>
  );
}

export default function Like() {
  let liked = $state(false);
  return <button type="button" class="like" onClick={() => (liked = !liked)}>{liked ? "Liked" : "Like"}</button>;
}
`,
  "src/components/lists.tsx": `import { Money, Note } from "./parts.tsx";
import Heart from "./parts.tsx";

const start = [{ id: "a", name: "mug", cents: 5 }, { id: "b", name: "cup", cents: 7 }];

export function Lines() {
  let lines = $state(start);
  let hits = $state(0);
  const total = $derived(lines.reduce((sum, { cents }) => sum + cents, 0));
  return (
    <div class="lines">
      <button type="button" class="turn" onClick={() => (lines = lines.toReversed())}>Turn</button>
      <button type="button" class="new" onClick={() => (lines = [...lines, { id: "c", name: "jug", cents: 1 }])}>New</button>
      <button type="button" class="drop" onClick={() => (lines = lines.filter(({ id }) => id !== "a"))}>Drop</button>
      <button type="button" class="back" onClick={() => (lines = [{ id: "a", name: "mug", cents: 5 }, ...lines])}>Back</button>
      <button type="button" class="raise" onClick={() => (lines = lines.map((line) => ({ ...line, cents: line.cents + 1 })))}>Raise</button>
      <ul>
        {lines.map((line) => (
          <li key={line.id} onClick={() => (hits += 1)}>
            <Money cents={line.cents} note={line.name} />
            <Note name={line.name} cents={line.cents} />
            <Heart />
            <Heart />
          </li>
        ))}
      </ul>
      <output><Money cents={total} /></output>
      <i>{hits}</i>
    </div>
  );
}

export function Fixed({ names }: { names: string[] }) {
  let all = $state(names);
  return <ol>{all.map((name) => <li key={name}><Heart /></li>)}</ol>;
}

export function Folded() {
  let open = $state(false);
  let names = $state(["x"]);
  return (
    <section>
      <button type="button" class="open" onClick={() => (open = !open)}>Open</button>
      <button type="button" class="more" onClick={() => (names = [...names, "y"])}>More</button>
      {open && <ul>{names.map((name) => <li key={name}><Heart /></li>)}</ul>}
    </section>
  );
}
`,
  "src/pages/index.tsx": 'import { Lines } from "../components/lists.tsx";\nexport default function Page() {\n  return <main><Lines /></main>;\n}\n',
  "src/pages/fixed.tsx": 'import { Fixed } from "../components/lists.tsx";\nimport Like from "../components/parts.tsx";\nexport default function Page() {\n  return <main><Fixed names={["p", "q"]} /><Like /></main>;\n}\n',
  "src/pages/folded.tsx": 'import { Folded } from "../components/lists.tsx";\nexport default function Page() {\n  return <main><Folded /></main>;\n}\n',
};

const early: Readonly<Record<string, string>> = {
  "src/cart.ts": `export const cart = $store({ lines: [{ id: "a", name: "ada" }, { id: "b", name: "bob" }] });
export const rename = (id: string, name: string): void => {
  cart.lines = cart.lines.map((line) => (line.id === id ? { ...line, name } : line));
};
export const drop = (id: string): void => {
  cart.lines = cart.lines.filter((line) => line.id !== id);
};
`,
  "src/components/early.tsx": `import { cart, drop, rename } from "../cart.ts";
import Heart from "./parts.tsx";

function Field({ name }: { name: string }) {
  const start = () => name.toUpperCase();
  let text = $state(start());
  return <p class="field"><input aria-label={name} value={text} onInput={(e) => (text = e.currentTarget.value)} /><b>{text}</b></p>;
}

function Photo({ src }: { src: string }) {
  let broken = $state(0);
  return <p class="photo"><img alt="" src={src} onError={() => (broken += 1)} /><b>{broken}</b></p>;
}

function Edit({ id, name }: { id: string; name: string }) {
  let edits = $state(0);
  return <input class="edit" title={String(edits)} value={name} onChange={(e) => { edits += 1; rename(id, e.currentTarget.value); }} onKeydown={(e) => { if (e.key === "Enter") drop(id); }} />;
}

export function Search() {
  let q = $state("");
  let names = $state(["apple", "berry"]);
  return (
    <div class="search">
      <input class="q" value={q} onInput={(e) => (q = e.currentTarget.value)} />
      <button type="button" class="more" onClick={() => (names = [...names, "bread"])}>More</button>
      <ul>{names.filter((name) => name.includes(q)).map((name) => <li key={name}><i>{name}</i><Heart /><Field name={name} /><Photo src={"/dot.svg?" + name} /></li>)}</ul>
    </div>
  );
}

export function Editor() {
  return <ol>{cart.lines.map((line) => <li key={line.id}><Edit id={line.id} name={line.name} /></li>)}</ol>;
}
`,
  "public/dot.svg": '<svg xmlns="http://www.w3.org/2000/svg" width="1" height="1"/>',
  "src/pages/early.tsx": 'import { Editor, Search } from "../components/early.tsx";\nexport default function Page() {\n  return <main><Search /><Editor /></main>;\n}\n',
};

const heard: Readonly<Record<string, string>> = {
  "src/log.ts": 'export const log = (what: string): void => {\n  document.body.dataset.log = [document.body.dataset.log, what, " "].join("");\n};\n',
  "src/components/heard.tsx": `import { log } from "../log.ts";

function Tag({ name }: { name: string }) {
  return (
    <button type="button" class="tag" onClick={(e) => log(\`tag:\${name}:\${e.currentTarget.className}\`)}>
      <b>{name}</b>
    </button>
  );
}

export function Nest() {
  let outer = $state<string[]>([]);
  let inner = $state<string[]>([]);
  return (
    <div class="nest" onClick={() => log("nest")}>
      <button type="button" class="fill" onClick={() => { outer = ["one", "two"]; inner = ["three", "four"]; }}>Fill</button>
      {outer.map((name) => <Tag key={name} name={name} />)}
      <p>{inner.map((name) => <Tag key={name} name={name} />)}</p>
    </div>
  );
}

function Count({ name }: { name: string }) {
  let n = $state(0);
  return <li>Item <button type="button" onClick={() => (n += 1)}>add</button><button type="button" onClick={() => (n -= 1)}>less</button><b>{\`\${name} \${n}\`}</b></li>;
}

export function Counts() {
  let names = $state(["one"]);
  return <div class="counts"><button type="button" onClick={() => (names = [...names, "two"])}>New</button><ul>{names.map((name) => <Count key={name} name={name} />)}</ul></div>;
}

export function Scroll() {
  let names = $state<string[]>([]);
  return (
    <section>
      <button type="button" class="many" onClick={() => (names = Array.from({ length: 50 }, (_, at) => \`\${names.length}-\${at}\`))}>Many</button>
      <ul class="box" tabindex="0" style="height: 50px; overflow: auto" onKeydown={(e) => { if (e.key === "r") names = names.map((name) => \`\${name}+\`); }}>{names.map((name) => <li key={name}>{name}</li>)}</ul>
      <my-box>{names.map((name) => <i key={name}>{name}</i>)}</my-box>
    </section>
  );
}
`,
  "src/elements.d.ts": 'import "statosphere";\ndeclare module "statosphere/jsx-runtime" {\n  namespace JSX {\n    interface IntrinsicElements {\n      "my-box": { children?: unknown };\n    }\n  }\n}\n',
  "src/pages/heard.tsx": 'import { Counts, Nest, Scroll } from "../components/heard.tsx";\nexport default function Page() {\n  return <main><Nest /><Scroll /><Counts /></main>;\n}\n',
};

const site = `row-components-${process.pid}`;
let server: StaticServer;
const errors: string[] = [];

test.beforeAll(async () => {
  const root = writeSite(site, { ...files, ...early, ...heard });
  const result = await build({ root });
  if (!result.ok) throw new Error(result.diagnostics.map(({ message }) => message).join("\n"));
  server = await startStaticServer({ root: `${root}/dist`, level: 1, port: 0 });
});
test.afterAll(async () => {
  await server?.close();
  removeSite(site);
});
test.beforeEach(({ page }) => {
  errors.length = 0;
  page.on("pageerror", ({ message }) => errors.push(message));
});
test.afterEach(() => expect(errors).toEqual([]));

const open = (page: Page, path: string): Promise<unknown> => page.goto(new URL(path, server.url).href);
const row = (page: Page, name: string): Locator => page.locator(".lines li", { has: page.getByRole("button", { name, exact: true }) });

test("each row keeps its own state when the list is put in another order", async ({ page }) => {
  await open(page, "/");
  await row(page, "mug").locator(".toggle").click();
  await row(page, "mug").locator(".like").first().click();
  await expect(row(page, "mug").locator("p")).toBeVisible();
  await expect(row(page, "cup").locator("p")).toBeHidden();
  await page.locator(".turn").click();
  await expect(page.locator(".toggle")).toHaveText(["cup", "mug"]);
  await expect(row(page, "mug").locator("p")).toBeVisible();
  await expect(row(page, "mug").locator(".like")).toHaveText(["Liked", "Like"]);
  await expect(row(page, "cup").locator(".like")).toHaveText(["Like", "Like"]);
});

test("a new row starts from its own item and works at once", async ({ page }) => {
  await open(page, "/");
  await page.locator(".new").click();
  const jug = row(page, "jug");
  await expect(jug.locator(".toggle")).toHaveAttribute("aria-expanded", "false");
  await expect(jug.locator(".money")).toHaveText("EUR 1/5");
  await jug.locator(".toggle").click();
  await jug.locator(".add").click();
  await expect(jug.locator("p")).toHaveText("JUG!? 1");
  await expect(row(page, "cup").locator("p")).toBeHidden();
});

test("new props reach a row and leave its state alone", async ({ page }) => {
  await open(page, "/");
  await row(page, "cup").locator(".toggle").click();
  await row(page, "cup").locator(".add").click();
  await row(page, "cup").getByRole("textbox").fill("typed");
  await page.locator(".raise").click();
  await expect(row(page, "cup").locator("p")).toHaveText("CUP!? 8 typed");
  await expect(row(page, "cup").getByRole("textbox")).toHaveValue("typed");
  await expect(row(page, "cup").locator(".money")).toHaveText("EUR 8/5");
  await expect(page.locator("output .money")).toHaveText("EUR 14/6");
});

test("a row that is removed and comes back starts again", async ({ page }) => {
  await open(page, "/");
  await row(page, "mug").locator(".like").first().click();
  await page.locator(".drop").click();
  await expect(page.locator(".toggle")).toHaveText(["cup"]);
  await page.locator(".back").click();
  await expect(row(page, "mug").locator(".like")).toHaveText(["Like", "Like"]);
  await row(page, "mug").locator(".like").first().click();
  await expect(row(page, "mug").locator(".like")).toHaveText(["Liked", "Like"]);
});

test("a click in a row's component reaches the handler of the row once", async ({ page }) => {
  await open(page, "/");
  await page.locator(".raise").click();
  await row(page, "mug").locator(".like").first().click();
  await expect(page.locator("i")).toHaveText("1");
});

test("the rows of a list that never changes work, beside the same component outside a list", async ({ page }) => {
  await open(page, "/fixed/");
  await page.locator("ol .like").nth(1).click();
  await expect(page.locator("ol .like")).toHaveText(["Like", "Liked"]);
  await page.locator("main > .like").click();
  await expect(page.locator(".like")).toHaveText(["Like", "Liked", "Liked"]);
});

test("the rows of a list in a branch keep their state while it is hidden", async ({ page }) => {
  await open(page, "/folded/");
  await page.locator(".more").click();
  await page.locator(".open").click();
  await page.locator(".like").nth(1).click();
  await expect(page.locator(".like")).toHaveText(["Like", "Liked"]);
  await page.locator(".open").click();
  await expect(page.locator(".like")).toHaveCount(0);
  await page.locator(".open").click();
  await expect(page.locator(".like")).toHaveText(["Like", "Liked"]);
});

test("what the visitor typed before the script came is kept, in the owner and in a row", async ({ page }) => {
  let release = (): void => {};
  const held = new Promise<void>((done) => {
    release = done;
  });
  await page.route("**/*.js", async (route) => {
    await held;
    await route.continue();
  });
  await page.goto(new URL("/early/", server.url).href, { waitUntil: "commit" });
  await page.locator(".q").fill("ber");
  await page.getByLabel("berry").fill("typed");
  release();
  await expect(page.locator(".search li i")).toHaveText(["berry"]);
  await expect(page.locator(".q")).toHaveValue("ber");
  await expect(page.locator(".field b")).toHaveText(["typed"]);
});

test("a new row runs its initialisers in order, and hears no error of an image that has no address yet", async ({ page }) => {
  await open(page, "/early/");
  await page.locator(".more").click();
  await expect(page.locator(".field b")).toHaveText(["APPLE", "BERRY", "BREAD"]);
  await expect(page.getByLabel("bread")).toHaveValue("BREAD");
  await expect(page.locator(".photo b")).toHaveText(["0", "0", "0"]);
});

test("a row's handler that writes a store while its row is being removed does no harm", async ({ page }) => {
  await open(page, "/early/");
  await page.locator(".edit").first().fill("changed");
  await page.locator(".edit").first().press("Enter");
  await expect(page.locator(".edit")).toHaveCount(1);
  await expect(page.locator(".edit")).toHaveValue("bob");
});

test.describe("without script", () => {
  test.use({ javaScriptEnabled: false });
  test("the built rows hold the first state of their components, and no root of their own", async ({ page }) => {
    await open(page, "/");
    await expect(page.locator(".toggle").first()).toHaveAttribute("aria-expanded", "false");
    await expect(page.locator(".lines li p").first()).toHaveText("MUG 5");
    await expect(page.locator(".lines li [data-c]")).toHaveCount(0);
  });
});

test("a handler of a row runs once and before those around the list, also where one list stands inside the parent of another", async ({ page }) => {
  await open(page, "/heard/");
  await page.locator(".fill").click();
  await page.evaluate("document.body.dataset.log = ''");
  await page.locator(".tag", { hasText: "one" }).click();
  await page.locator(".tag b", { hasText: "four" }).click();
  await expect(page.locator("body")).toHaveAttribute("data-log", "tag:one:tag nest tag:four:tag nest ");
});

test("a list filled from nothing leaves the focus and the scrolling of its parent alone, and never moves a custom element", async ({ page }) => {
  await page.addInitScript(`customElements.define("my-box", class extends HTMLElement {
    connectedCallback() { this.dataset.in = Number(this.dataset.in ?? 0) + 1; }
  });`);
  await open(page, "/heard/");
  const box = page.locator(".box");
  await page.locator(".many").click();
  await expect(box.locator("li")).toHaveCount(50);
  await box.focus();
  await box.evaluate((ul) => { ul.scrollTop = 200; });
  await box.evaluate((ul) => { ul.addEventListener("blur", () => { ul.dataset.blurred = ""; }); });
  await box.press("r");
  await expect(box.locator("li").first()).toHaveText("0-0+");
  await expect(box).toBeFocused();
  await expect(box).not.toHaveAttribute("data-blurred");
  expect(await box.evaluate((ul) => ul.scrollTop)).toBe(200);
  await expect(page.locator("my-box")).toHaveAttribute("data-in", "1");
});

test("a handler of a row keeps its element when something else puts one beside it", async ({ page }) => {
  await open(page, "/heard/");
  const counts = page.locator(".counts");
  await counts.getByRole("button", { name: "New" }).click();
  await page.evaluate(`for (const row of document.querySelectorAll(".counts li")) row.firstChild.replaceWith(document.createElement("font"))`);
  for (const name of ["one", "two"]) {
    const line = counts.locator("li", { hasText: name });
    await line.getByRole("button", { name: "add" }).click();
    await line.getByRole("button", { name: "add" }).click();
    await line.getByRole("button", { name: "less" }).click();
    await expect(line.locator("b")).toHaveText(`${name} 1`);
  }
});
