import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { expect, test } from "@playwright/test";
import { type DevProject, openDev } from "../helpers/dev.ts";
import { devFiles } from "../helpers/dev-site.ts";
import { removeSite, repoRoot, writeSite } from "../helpers/site.ts";

const fixtures = join(repoRoot, "fixtures", "diagnostics");
const folders = readdirSync(fixtures).filter((name) => /^ss4\d{3}$/.test(name));

test("a URL attribute bound to state is written alike by the build and the browser on a site with a base", async ({ page }, info) => {
  const site = `checks-url-base-${info.project.name}`;
  let project: DevProject | undefined;
  try {
    project = await openDev(
      writeSite(site, {
        ...devFiles,
        "stato.config.ts": 'export default { site: "https://example.com", base: "/docs/", urls: "file" };\n',
        "src/pages/index.tsx": `export function Links() {
  let to = $state("/");
  let bad = $state("javascript:alert(1)");
  return <p><button onClick={() => { to = "/next/"; bad = "/good/"; }}>Go</button><a href={to}>A</a><a href={bad}>B</a></p>;
}
export default function Page() {
  return <Links />;
}
`,
      }),
      {},
      "/docs/",
    );
    const warnings: string[] = [];
    page.on("console", (message) => {
      if (/^SS\d/.test(message.text())) warnings.push(message.text());
    });
    await page.goto(new URL("/docs/", project.url).href);
    await expect(page.locator("[data-c]"), project.log.join("\n")).toHaveAttribute("data-enhanced", "");
    const hrefs = (): Promise<(string | null)[]> => Promise.all([0, 1].map((at) => page.locator("a").nth(at).getAttribute("href")));
    expect(await hrefs()).toEqual(["/", "#"]);
    await page.waitForTimeout(200);
    expect(warnings).toEqual([]);
    await page.locator("button").click();
    expect(await hrefs()).toEqual(["/next/", "/good/"]);
  } finally {
    await project?.close();
    removeSite(site);
  }
});

for (const name of folders) {
  const code = name.toUpperCase();
  for (const side of ["trigger", "near-miss"]) {
    test(`${code} ${side} reports ${side === "trigger" ? `only ${code}` : "nothing"}`, async ({ page }, info) => {
      const site = `checks-${name}-${side}-${info.project.name}`;
      const source = readFileSync(join(fixtures, name, `${side}.tsx`), "utf8");
      let project: DevProject | undefined;
      try {
        project = await openDev(writeSite(site, { ...devFiles, "src/pages/index.tsx": source }));
        const warnings: string[] = [];
        page.on("console", (message) => {
          if (/^SS\d/.test(message.text())) warnings.push(message.text());
        });
        await page.goto(project.url);
        await expect(page.locator("[data-c]"), project.log.join("\n")).toHaveCount(1);
        if (side === "trigger") await expect.poll(() => warnings.length).toBeGreaterThan(0);
        else {
          await expect(page.locator("[data-c]")).toHaveAttribute("data-enhanced", "");
          await page.waitForTimeout(200);
        }
        expect([...new Set(warnings.map((text) => text.slice(0, 6)))]).toEqual(side === "trigger" ? [code] : []);
        if (side !== "trigger") return;
        expect(warnings[0]).toContain("src/pages/index.tsx:");
        await expect(page.locator("stato-overlay .warnings pre").first()).toContainText(code);
        expect(project.log.join("\n")).toContain(code);
      } finally {
        await project?.close();
        removeSite(site);
      }
    });
  }
}
