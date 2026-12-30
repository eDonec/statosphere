import { appendFileSync, readdirSync, readFileSync } from "node:fs";
import { names, only } from "./plan.mjs";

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
for (const { set, engine, mode, seed, findings } of all) for (const { id, what, old } of findings) {
  const key = `${set} seed ${seed} case ${id}`;
  const one = merged.get(key) ?? { where: [], what, old };
  one.where.push(`${engine} ${mode}`);
  merged.set(key, one);
}
for (const [key, { where, what, old }] of merged) lines.push(`### ${key} (${where.join(", ")})`, "", `On 0.10.0: ${old || "not asked"}`, "", "```", what, "```", "");
const text = lines.join("\n");
console.log(text);
if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, text.length > 900_000 ? `${text.slice(0, 900_000)}\n\nCut here; the log has the rest.` : text);
if (missing.length + merged.size > 0) process.exit(1);
