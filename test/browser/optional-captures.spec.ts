import { readFileSync } from "node:fs";
import { expect, test } from "@playwright/test";
import { build } from "../../src/build/index.ts";
import { startStaticServer, type StaticServer } from "../../src/dev/static.ts";
import { type DevProject, openDev } from "../helpers/dev.ts";
import { devFiles } from "../helpers/dev-site.ts";
import { removeSite, writeSite } from "../helpers/site.ts";

const page = `${readFileSync("fixtures/optional-captures/input.tsx", "utf8").split("export default")[0]}
function Label({ open, label, tone }: { open?: boolean; label?: string; tone?: string }) {
  let clicks = $state(0);
  return <button type="button" class="label" aria-expanded={open} title={clicks > 0 ? label : "new"} data-tone={clicks > 0 ? String(tone) : "-"} onClick={() => (clicks += 1)}>{clicks}</button>;
}
function Parent() {
  let label = $state<string>();
  let open = $state(false);
  return (
    <div>
      <button type="button" class="more" onClick={() => { open = !open; label = open ? "open" : undefined; }}>More</button>
      <Label open={open} label={label} />
      {open && <Label label={label} tone="soft" />}
    </div>
  );
}
export default function Page() {
  return <main><Picker note="A note" rows={[{ id: "a" }, { id: "b", note: "B" }]} /><Picker start="2025" big={null} rows={[]} /><Parent /></main>;
}
`;

for (const kind of ["build", "dev"] as const) {
  test(`what may be undefined is undefined in the browser, in a ${kind}`, async ({ page: tab }) => {
    const site = `optional-captures-${kind}-${process.pid}-${test.info().project.name}`;
    const root = writeSite(site, { ...devFiles, "src/pages/index.tsx": page });
    let server: StaticServer | undefined;
    let dev: DevProject | undefined;
    const errors: string[] = [];
    tab.on("pageerror", ({ message }) => errors.push(message));
    try {
      if (kind === "dev") dev = await openDev(root);
      else {
        expect((await build({ root })).diagnostics).toEqual([]);
        server = await startStaticServer({ root: `${root}/dist`, level: 1, port: 0 });
      }
      await tab.goto(new URL("/", server?.url ?? dev?.url).href);
      const pickers = tab.locator("main > div");
      await expect(pickers.nth(0).locator("button")).toHaveAttribute("title", "A note");
      await pickers.nth(0).locator("button").click();
      await expect(pickers.nth(0).locator("p").first()).toHaveText("undefined");
      await pickers.nth(0).locator("li").nth(1).click();
      await expect(pickers.nth(0).locator("p").last()).toHaveText("B");
      await pickers.nth(0).locator("li").nth(0).click();
      await expect(pickers.nth(0).locator("p").last()).toHaveText("no note");
      await expect(pickers.nth(1).locator("button")).toHaveText("2025");
      await pickers.nth(1).locator("button").click();
      await expect(pickers.nth(1).locator("button")).toHaveText("Pick a date");
      await expect(pickers.nth(1).locator("button")).not.toHaveAttribute("title");
      await expect(pickers.nth(1).locator("p").first()).toHaveText("null");
      const labels = tab.locator(".label");
      await labels.nth(0).click();
      await expect(labels.nth(0)).not.toHaveAttribute("title");
      await expect(labels.nth(0)).toHaveAttribute("data-tone", "undefined");
      await tab.locator(".more").click();
      await expect(labels.nth(0)).toHaveAttribute("title", "open");
      await expect(labels.nth(1)).not.toHaveAttribute("aria-expanded");
      await labels.nth(1).click();
      await expect(labels.nth(1)).toHaveAttribute("title", "open");
      await expect(labels.nth(1)).toHaveAttribute("data-tone", "soft");
      expect(errors).toEqual([]);
    } finally {
      await dev?.close();
      await server?.close();
      removeSite(site);
    }
  });
}
