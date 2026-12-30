import { readFileSync, writeFileSync } from "node:fs";

const file = "test/browser/hot-reload.spec.ts";
const line = `  expect(await working(page)).toEqual([...each("one", "v4"), ...each("two", "v4"), ...others()].sort());`;
const text = readFileSync(file, "utf8");
if (text.split(line).length !== 2) throw new Error("the line of the test is not there once");
writeFileSync(file, text.replace(line, `  const seenAt80 = await working(page);
  const lacks = async (): Promise<string[]> => { const calls = (await page.evaluate("calls")) as string[]; return ["one observer v4", "two observer v4"].filter((what) => !calls.some((call) => call.startsWith(what))); };
  const lacked = await lacks();
  if (lacked.length > 0) {
    const start = Date.now();
    while (Date.now() - start < 5000 && (await lacks()).length > 0) await page.waitForTimeout(10);
    const still = await lacks();
    console.log(\`LOOK lacked \${lacked.join(" and ")}; \${still.length === 0 ? \`LATE, there after \${Date.now() - start} ms more\` : \`MISSING for 5 s: \${still.join(" and ")}; after another change: \${(await working(page)).filter((what) => what.includes("observer")).join(" and ") || "none"}\`}\`);
  } else console.log("LOOK all there");
  expect(seenAt80).toEqual([...each("one", "v4"), ...each("two", "v4"), ...others()].sort());`));
