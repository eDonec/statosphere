import { expect, test } from "@playwright/test";
import { build } from "../../src/build/index.ts";
import { startStaticServer, type StaticServer } from "../../src/dev/static.ts";
import { type DevProject, openDev } from "../helpers/dev.ts";
import { devFiles } from "../helpers/dev-site.ts";
import { removeSite, writeSite } from "../helpers/site.ts";

const files = {
  "src/plain.ts": `export const Names = $context<{ names: string[] }>({ names: ["a"] });
export const percent = (share: number): string => \`\${share * 100}%\`;
`,
  "src/marked.tsx": `export const Tone = $context<{ tone: string }>({ tone: "calm" });
export const Mark = () => { const { tone } = $use(Tone); return <b class={tone}>mark</b>; };
export const shout = (text: string): string => text.toUpperCase();
`,
  "src/behind.ts": `export const Later = $context<string[]>([]);
export const Live = $context.live<{ n: number }>();
export const half = (n: number): number => n / 2;
`,
  "src/start.client.ts": `import { half } from "./behind.ts";
export default (element: HTMLElement) => { element.title = String(half(8)); };
`,
  "src/components/page.tsx": `import { percent } from "../plain.ts";
import { Mark, shout } from "../marked.tsx";
import start from "../start.client.ts";
export function Text() {
  let share = $state(0.5);
  return <button type="button" onClick={() => (share = 1)}>{percent(share)}</button>;
}
export function Handler() {
  let text = $state("low");
  return <button type="button" onClick={() => (text = shout(text))}>{text}</button>;
}
export const Behaved = () => <i use={start}><Mark /></i>;
`,
  "src/pages/index.tsx": `import { Behaved, Handler, Text } from "../components/page.tsx";
export default () => <main><Text /><Handler /><Behaved /></main>;
`,
};

for (const kind of ["build", "dev"] as const) {
  test(`a function beside a context runs in the browser, in a ${kind}`, async ({ page }) => {
    const site = `context-modules-${kind}-${process.pid}`;
    const errors: string[] = [];
    page.on("pageerror", ({ message }) => {
      if (!message.endsWith("/_stato/events due to access control checks.")) errors.push(message);
    });
    const root = writeSite(site, { ...devFiles, ...files });
    let server: StaticServer | undefined;
    let dev: DevProject | undefined;
    try {
      if (kind === "dev") dev = await openDev(root);
      else {
        expect((await build({ root })).diagnostics).toEqual([]);
        server = await startStaticServer({ root: `${root}/dist`, level: 1, port: 0 });
      }
      await page.goto(server?.url ?? dev?.url ?? "");
      const buttons = page.locator("main button");
      await expect(buttons).toHaveText(["50%", "low"]);
      await expect(page.locator("i")).toHaveAttribute("title", "4");
      for (const button of await buttons.all()) await button.click();
      await expect(buttons).toHaveText(["100%", "LOW"]);
      await expect(page.locator("i b")).toHaveAttribute("class", "calm");
      expect(errors).toEqual([]);
    } finally {
      await dev?.close();
      await server?.close();
      removeSite(site);
    }
  });
}
