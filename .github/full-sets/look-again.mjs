import { readFileSync, writeFileSync } from "node:fs";

const file = "test/browser/hot-reload.spec.ts";
let text = readFileSync(file, "utf8");
const put = (from, to) => {
  if (text.split(from).length !== 2) throw new Error(`not there once: ${from}`);
  text = text.replace(from, () => to);
};
put(`  for (const width of [450, 900]) {\n    await page.setViewportSize({ width, height: 700 });`, `  await page.evaluate("globalThis.framesAt = []; globalThis.togglesAt = []; { const count = (now) => { if (framesAt.length < 1000) { framesAt.push(performance.now()); requestAnimationFrame(count); } }; requestAnimationFrame(count); }");
  for (const width of [450, 900]) {
    await page.setViewportSize({ width, height: 700 });`);
put(`root.style.display === 'none' ? '' : 'none';");`, `root.style.display === 'none' ? '' : 'none'; togglesAt.push(performance.now());");`);
put(`  const calls = (await page.evaluate("calls")) as string[];\n  return [`, `  const calls = (await page.evaluate("calls.slice()")) as string[];
  const lacks = async (): Promise<string[]> => { const now = (await page.evaluate("calls")) as string[]; return ["one", "two", "three"].filter((who) => now.some((call) => call.startsWith(who + " interval")) && !now.some((call) => call.startsWith(who + " observer"))); };
  const lacked = await lacks();
  if (lacked.length > 0) {
    const frames = await page.evaluate("(() => { const [a, b] = togglesAt, end = performance.now(); return framesAt.filter((at) => at > a && at < b).length + ' frames between the toggles (' + Math.round(b - a) + ' ms), ' + framesAt.filter((at) => at > b).length + ' after the second (' + Math.round(end - b) + ' ms)'; })()");
    const start = Date.now();
    while (Date.now() - start < 5000 && (await lacks()).length > 0) await page.waitForTimeout(10);
    const still = await lacks();
    let said = "LATE, there after " + (Date.now() - start) + " ms more";
    if (still.length > 0) {
      await page.evaluate("for (const root of document.querySelectorAll('section')) root.style.display = 'none';");
      await page.waitForTimeout(1000);
      const then = await lacks();
      said = "NOT CALLED for 5 s, after one more toggle " + (then.length === 0 ? "it answers" : "MISSING " + then.join(" and "));
    }
    console.log("\\nLOOK lacked " + lacked.join(" and ") + "; " + frames + "; " + said);
  } else console.log("\\nLOOK all there");
  return [`);
writeFileSync(file, text);
