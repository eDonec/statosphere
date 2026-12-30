import { appendFileSync, readdirSync, readFileSync } from "node:fs";
import { names, only } from "./plan.mjs";

const known = JSON.parse(readFileSync(new URL("known.json", import.meta.url), "utf8"));
const expected = JSON.parse(readFileSync(new URL("expected.json", import.meta.url), "utf8"));
let refusals = 0;
const [folder, title] = process.argv.slice(2);
const results = new Map(readdirSync(folder, { recursive: true }).filter((file) => file.endsWith(".json")).map((file) => JSON.parse(readFileSync(`${folder}/${file}`, "utf8"))).map((one) => [one.name, one]));
const missing = names.filter((name) => !results.has(name) || results.get(name).failed !== undefined);
const all = names.filter((name) => !missing.includes(name)).map((name) => results.get(name));
const sums = new Map();
for (const { set, engine, mode, total, right, refused, findings } of all) {
  const key = `${set} ${engine} ${mode}`;
  const sum = sums.get(key) ?? [0, 0, 0, 0, 0];
  [1, total, right, refused.length, findings.length].forEach((value, at) => { sum[at] += value; });
  sums.set(key, sum);
}
const lines = [`# ${title}`, "", ...(only ? [`PARTIAL: only ${only.join(", ")}`, ""] : []), "| Set | Seeds | Cases | Right | Refused | Findings |", "| --- | --- | --- | --- | --- | --- |", ...[...sums].map(([key, sum]) => `| ${key} | ${sum.join(" | ")} |`), "", `No result: ${missing.length === 0 ? "none" : missing.join(", ")}`, "", "## Notes", ""];
for (const { name, notes = [] } of all) for (const note of notes) lines.push(`- ${name}: ${note}`);
lines.push("", "## Findings", "");
for (const name of missing) if (results.has(name)) lines.push(`### ${name}: no result`, "", "```", results.get(name).failed, "```", "");
const merged = new Map();
const still = new Set();
for (const { name, refused } of all) for (const { id, what } of refused) {
  const text = known[`${name}-${id}`]?.refused;
  if (text !== undefined && what.includes(text)) still.add(`${name}-${id}`);
}
for (const { set, engine, mode, seed, findings } of all) for (const { id, what, old } of findings) {
  const name = `${set}-${engine}-${mode}-${seed}-${id}`;
  if (expected[name] !== undefined && what.startsWith(`NEWLY REFUSED ${expected[name]}`)) { refusals++; continue; }
  const first = known[name]?.first;
  if (first !== undefined ? what.startsWith(`${first}\n`) : known[name] !== undefined && /GOT +(.*)/.exec(what)?.[1] === known[name]) {
    still.add(name);
    continue;
  }
  const key = `${set} seed ${seed} case ${id}`;
  const one = merged.get(key) ?? { where: [], what, old };
  one.where.push(`${engine} ${mode}`);
  merged.set(key, one);
}
for (const [key, { where, what, old }] of merged) lines.push(`### ${key} (${where.join(", ")})`, "", `On 0.10.0: ${old || "not asked"}`, "", "```", what, "```", "");
const ran = Object.keys(known).filter((name) => all.some((one) => name.startsWith(`${one.name}-`)));
const gone = ran.filter((name) => !still.has(name) && !all.some(({ name: run, findings, refused }) => [...findings, ...refused].some(({ id }) => name === `${run}-${id}`)));
const stopped = ran.filter((name) => known[name].mended !== undefined && !still.has(name) && all.some(({ name: run, refused }) => refused.some(({ id, what }) => name === `${run}-${id}` && what.includes(known[name].mended))));
const changed = ran.filter((name) => !still.has(name) && !gone.includes(name) && !stopped.includes(name));
const at = lines.indexOf("## Notes");
lines.splice(at, 0, `Findings: ${merged.size}`, "", `Refused since 0.10.0 on purpose (expected.json): ${refusals}`, "", "## Known failures", "", ...Object.keys(known).map((name) => `- ${name}: ${still.has(name) ? "still fails" : gone.includes(name) ? "PASSES NOW, take it off known.json" : stopped.includes(name) ? `REFUSED WITH ${known[name].mended} NOW, take it off known.json` : changed.includes(name) ? "FAILS OR IS REFUSED IN ANOTHER WAY" : "no result"}`), "");
const text = lines.join("\n");
console.log(text);
if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, text.length > 900_000 ? `${text.slice(0, 900_000)}\n\nCut here; the log has the rest.` : text);
if (missing.length + merged.size + gone.length + stopped.length + changed.length > 0) process.exit(1);
