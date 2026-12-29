import { expect, type Page, test } from "@playwright/test";
import { build } from "../../src/build/index.ts";
import { startStaticServer, type StaticServer } from "../../src/dev/static.ts";
import { type DevProject, openDev } from "../helpers/dev.ts";
import { devFiles } from "../helpers/dev-site.ts";
import { removeSite, writeSite } from "../helpers/site.ts";

const files: Readonly<Record<string, string>> = {
  ...devFiles,
  "src/late.ts": "export const isLate = (day: number): boolean => day > 2;\n",
  "src/components/days.tsx": `import type { Children } from "statosphere";
export type Off = (day: number) => boolean;
export function Days({ disabled, name }: { disabled?: boolean | Off; name: string }) {
  let first = $state(1);
  const off = $derived(typeof disabled === "function" ? disabled(first) : disabled);
  return <p class={name}><button type="button" onClick={() => (first += 1)}>{first}</button><b data-off={off} /></p>;
}
export const Mid = ({ ...rest }: { disabled?: Off; name: string }) => <Days {...rest} />;
export function Said({ children }: { children: (n: number) => string }) {
  let n = $state(1);
  return <p class="said" onClick={() => (n += 1)}>{children(n)}</p>;
}
export function Watch({ format }: { format: (n: number) => string }) {
  let n = $state(1);
  $effect(() => { document.title = format(n); });
  return <button type="button" class="watch" onClick={() => (n += 1)}>{n}</button>;
}
export function List({ keep }: { keep: Off }) {
  let days = $state([1, 2, 3]);
  return <div class="list"><button type="button" onClick={() => (days = [...days, days.length + 1])}>add</button><ul>{days.map((day) => <li key={day} data-kept={keep(day)}>{day}</li>)}</ul><i>{days.filter(keep).length}</i></div>;
}
const built = [1, 2, 3, 4];
export function Shown({ keep }: { keep: Off }) {
  let all = $state(true);
  return <div class="shown"><button type="button" onClick={() => (all = !all)}>all</button><ul>{built.filter((day) => all || keep(day)).map((day) => <li key={day}>{day}</li>)}</ul></div>;
}
export function Both({ textOf }: { textOf: (n: number) => string }) {
  let said = $state("-");
  return <p class="both"><button type="button" onClick={() => (said = textOf(1))}>{said}</button><b>{textOf(2)}</b></p>;
}
export function Plain({ textOf }: { textOf: (n: number) => string }) {
  return <p class="plain">{textOf(3)}</p>;
}
export function Pair({ textOf }: { textOf: (n: number) => string }) {
  return <div class="pair"><Both textOf={textOf} /><Plain textOf={textOf} /></div>;
}
export function Ask({ choose }: { choose: (word: string) => string }) {
  let said = $state("-");
  return <button type="button" class="ask" onClick={() => (said = choose("yes"))}>{said}</button>;
}
const Ctx = $context.live<{ disabled?: Off; month: number }>();
export function Around({ disabled, children }: { disabled?: Off; children?: Children }) {
  let month = $state(0);
  return <section class="around"><button type="button" onClick={() => (month += 1)}>month</button><Ctx.Provider value={{ disabled, month }}>{children}</Ctx.Provider></section>;
}
export function Day({ day }: { day: number }) {
  const ctx = $use(Ctx);
  return <button type="button" class="day" disabled={ctx.disabled?.(day + ctx.month)}>{day}</button>;
}
export function Row({ word, format }: { word: string; format: (word: string) => string }) {
  let on = $state(false);
  return <li class="row" onClick={() => (on = !on)}>{on ? format(word) : word}</li>;
}
`,
  "src/components/app.tsx": `import { isLate } from "../late.ts";
import { Around, Ask, Both, Day, Days, List, Mid, Pair, Plain, Row, Said, Shown, Watch } from "./days.tsx";
export function App() {
  let last = $state(2);
  let answer = $state("none");
  let more = $state(false);
  let words = $state(["a"]);
  const named = (n: number): string => \`named \${n}-\${last}\`;
  return (
    <section>
      <button type="button" class="last" onClick={() => (last += 1)}>{last}</button>
      <Days name="own" disabled={(day) => day > last} />
      <Days name="value" disabled />
      <Days name="none" />
      <Mid name="mid" disabled={isLate} />
      <Said>{(n) => \`\${n} of \${last}\`}</Said>
      <Watch format={(n) => \`\${n}/\${last}\`} />
      <List keep={(day) => day <= last} />
      <Shown keep={(day) => day <= last} />
      <Ask choose={(word) => word.toUpperCase() + last} />
      <button type="button" class="answer" onClick={() => (answer = named(0))}>answer</button>
      <Both textOf={(n) => \`\${n}-\${last}\`} />
      <Both textOf={named} />
      <Plain textOf={(n) => \`\${n}-\${last}\`} />
      <Plain textOf={named} />
      <Pair textOf={(n) => \`pair \${n}-\${last}\`} />
      <output>{answer}</output>
      <Around disabled={(day) => day > last}><Day day={2} /></Around>
      <button type="button" class="more" onClick={() => (more = !more)}>more</button>
      {more && <div><Days name="branch" disabled={(day) => day > last} /></div>}
      <button type="button" class="add" onClick={() => (words = [...words, "b"])}>add</button>
      <ol>{words.map((word) => <Row key={word} word={word} format={(text) => \`\${text}\${word}\${last}\`} />)}</ol>
    </section>
  );
}
`,
  "src/pages/index.tsx": `import { App } from "../components/app.tsx";
export default () => <main><App /></main>;
`,
};

const site = `called-props-${process.pid}`;
let server: StaticServer;
let root = "";
let problems: string[] = [];

test.beforeAll(async () => {
  root = writeSite(site, files);
  const result = await build({ root });
  expect(result.diagnostics).toEqual([]);
  server = await startStaticServer({ root: `${root}/dist`, level: 1, port: 0 });
});
test.afterAll(async () => {
  await server?.close();
  removeSite(site);
});
test.beforeEach(({ page: on }) => {
  problems = [];
  on.on("pageerror", ({ message }) => problems.push(message));
});

const isOff = (on: Page, name: string, off: boolean) => expect(on.locator(`.${name} b[data-off]`)).toHaveCount(off ? 1 : 0);

async function drive(on: Page): Promise<void> {
  const next = (name: string) => on.locator(`.${name} button`).first().click();
  await expect(on).toHaveTitle("1/2");
  await expect(on.locator(".plain")).toHaveText(["3-2", "named 3-2", "pair 3-2"]);
  await expect(on.locator(".both b")).toHaveText(["2-2", "named 2-2", "pair 2-2"]);
  for (const button of await on.locator(".both button").all()) await button.click();
  await expect(on.locator(".both button")).toHaveText(["1-2", "named 1-2", "pair 1-2"]);
  for (const [name, off] of [["own", false], ["value", true], ["none", false], ["mid", false]] as const) await isOff(on, name, off);
  for (const name of ["own", "value", "none", "mid"]) {
    await next(name);
    await next(name);
  }
  for (const [name, off] of [["own", true], ["value", true], ["none", false], ["mid", true]] as const) await isOff(on, name, off);

  await expect(on.locator(".said")).toHaveText("1 of 2");
  await on.locator(".said").click();
  await expect(on.locator(".said")).toHaveText("2 of 2");
  await on.locator(".watch").click();
  await expect(on).toHaveTitle("2/2");
  await next("list");
  await expect(on.locator(".list li[data-kept]")).toHaveCount(2);
  await expect(on.locator(".list i")).toHaveText("2");
  await next("shown");
  await expect(on.locator(".shown li:visible")).toHaveText(["1", "2"]);
  await expect(on.locator(".day")).toBeEnabled();
  await next("around");
  await expect(on.locator(".day")).toBeDisabled();
  await on.locator(".more").click();
  await next("branch");
  await next("branch");
  await isOff(on, "branch", true);
  await on.locator(".add").click();
  await on.locator(".row").nth(1).click();
  await expect(on.locator(".row")).toHaveText(["a", "bb2"]);

  await on.locator(".last").click();
  await isOff(on, "own", false);
  await isOff(on, "mid", true);
  await isOff(on, "branch", false);
  await expect(on.locator(".said")).toHaveText("2 of 3");
  await expect(on).toHaveTitle("2/3");
  await expect(on.locator(".list li[data-kept]")).toHaveCount(3);
  await expect(on.locator(".list i")).toHaveText("3");
  await expect(on.locator(".shown li:visible")).toHaveText(["1", "2", "3"]);
  await expect(on.locator(".day")).toBeEnabled();
  await expect(on.locator(".row")).toHaveText(["a", "bb3"]);

  await expect(on.locator(".plain")).toHaveText(["3-3", "named 3-3", "pair 3-3"]);
  await expect(on.locator(".both b")).toHaveText(["2-3", "named 2-3", "pair 2-3"]);
  await expect(on.locator(".both button")).toHaveText(["1-2", "named 1-2", "pair 1-2"]);
  for (const button of await on.locator(".both button").all()) await button.click();
  await expect(on.locator(".both button")).toHaveText(["1-3", "named 1-3", "pair 1-3"]);
  await on.locator(".ask").click();
  await expect(on.locator(".ask")).toHaveText("YES3");
  await on.locator(".answer").click();
  await expect(on.locator("output")).toHaveText("named 0-3");
  expect(problems).toEqual([]);
}

test("a component calls the functions it is given and follows the state they read", async ({ page: on }) => {
  await on.goto(server.url);
  await drive(on);
});

test("the dev server runs it, and an edit of the function is taken", async ({ page: on }, info) => {
  test.setTimeout(60_000);
  const name = `called-props-dev-${info.project.name}-${info.workerIndex}`;
  const project: DevProject = await openDev(writeSite(name, files));
  try {
    await on.goto(project.url);
    await drive(on);
    project.edit("src/components/app.tsx", "} of $", "} from $");
    await expect(on.locator(".said")).toHaveText(/^\d from \d$/);
    project.edit("src/components/app.tsx", '<Days name="none" />', '<Days name="none" disabled={(day) => day > 0} />');
    await isOff(on, "none", true);
    expect(problems).toEqual([]);
  } finally {
    await project.close();
    removeSite(name);
  }
});
