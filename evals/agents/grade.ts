import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { type Grading, openGrading } from "./grading.ts";

const home = resolve(process.argv[2] ?? ".");
const named = join(home, "scenario");
const scenario = existsSync(named) ? readFileSync(named, "utf8").trim() : "lanterna";

const grading = openGrading(home, join(home, scenario));
const { default: grade } = (await import(`./scenarios/${scenario}/grade.ts`)) as { default: (grading: Grading) => Promise<void> };
await grade(grading);

const failed = grading.outcomes.filter(({ problem }) => problem !== undefined);
writeFileSync(join(home, "grade.json"), JSON.stringify(grading.outcomes, null, 2));
for (const { check, problem } of failed) console.log(`FAIL ${check}: ${problem}`);
const notes = grading.outcomes.filter(({ note }) => note !== undefined);
for (const { check, note } of notes) console.log(`note ${check}: ${note}`);
const total = grading.outcomes.length - notes.length;
console.log(`${scenario}: ${total - failed.length} of ${total} checks pass`);
process.exitCode = failed.length === 0 ? 0 : 1;
