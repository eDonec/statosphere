import { readFileSync, writeFileSync } from "node:fs";

const file = "test/browser/mount.spec.ts";
let text = readFileSync(file, "utf8");
const put = (from, to) => {
  if (text.split(from).length !== 2) throw new Error(`not there once: ${from}`);
  text = text.replace(from, () => to);
};
put(`    await expect(page.locator(".hint")).toHaveText("now 0");
    await page.locator(".quietly").click();
    await page.locator(".loud").click();
`, `    await expect(page.locator(".hint")).toHaveText("now 0");
    const look = (what: string) => page.evaluate((what) => {
      const at = globalThis as any, doc = (globalThis as any).document;
      const hint = doc.querySelector(".hint");
      if (at.held === undefined) {
        at.held = { hint, node: hint.lastChild };
        at.clicks = [];
        doc.addEventListener("click", ({ target }: any) => { at.clicks.push(target.className + (target.closest("[data-c]")?.hasAttribute("data-enhanced") ? " started" : " NOT STARTED")); }, true);
      }
      const all = [...doc.querySelectorAll("[data-c]")];
      return what + ": " + [".quietly", ".loud", ".hint"].map((one) => doc.querySelector(one)?.textContent).join(" / ") + ", not started: " + (all.filter((one: any) => !one.hasAttribute("data-enhanced")).map((one: any) => one.className || one.tagName).join() || "none") + ", clicks " + at.clicks.join(" + ") + ", the hint " + (at.held.hint === hint ? "is the same" : "is ANOTHER") + ", its first node " + (at.held.node?.isConnected ? "in the page" : "GONE") + " with " + at.held.node?.data;
    }, what);
    const said = [await look("before")];
    await page.locator(".quietly").click();
    said.push(await look("after one"));
    await page.locator(".loud").click();
    await page.waitForTimeout(300);
    said.push(await look("after two"));
    console.log("\\nLOOK " + ((await page.locator(".hint").textContent()) === "now 2" ? "right" : "LOST") + "; " + said.join("; "));
`);
writeFileSync(file, text);
