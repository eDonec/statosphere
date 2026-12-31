import { spawn } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import type { Result } from "./shared.ts";

const [set, engine, mode, count, ...seeds] = process.argv.slice(2) as [string, string, string, string, ...string[]];
const { OLD, NEW, REF, OUT } = process.env as Record<string, string>;
const script = { handed: "handed.ts", values: "values.ts", played: "values.ts", slots: "slots.ts", starts: "starts.ts", modules: "more.ts", spreads: "more.ts", family: "more.ts", legit: "more.ts", reads: "more.ts", kids: "kids.ts", order: "order.ts", beside: "beside.ts", rows: "rows.mjs", first: "first.ts", "bytes-handed": "bytes.ts", "bytes-pages": "bytes.ts" }[set];
if (script === undefined || !OLD || !NEW || !OUT) throw new Error("usage");
mkdirSync(OUT, { recursive: true });

const once = (repo: string, seed: string, only?: string[]): Promise<Result | { failed: string }> =>
  new Promise((done) => {
    const child = spawn(process.execPath, [`${import.meta.dirname}/${script}`, repo, seed, count, ...(only && set === "rows" ? [only.join(",")] : [])], { env: { ...process.env, ENGINE: engine, MORE: set, DEV: mode === "dev" ? "1" : "", KIND: set.slice(6), PLAY: set === "played" ? "1" : "", ...(set === "handed" && { CASES: OLD }) } });
    let text = "";
    for (const stream of [child.stdout, child.stderr]) stream.setEncoding("utf8").on("data", (part: string) => (text += part));
    child.on("close", (code, signal) => {
      const said = /\nRESULT(.*)\n/.exec(text)?.[1];
      try {
        done(JSON.parse(said!));
      } catch {
        done({ failed: `exit ${code} ${signal ?? ""}\n${text.slice(-4000)}` });
      }
    });
  });

const one = async (seed: string): Promise<void> => {
  const name = `${set}-${engine}-${mode}-${seed}`;
  const start = Date.now();
  const now = await once(NEW, seed);
  let findings: { id: string; what: string; old: string }[] = [];
  if (!("failed" in now)) {
    let wrong = now.wrong;
    if (set === "first" || set === "starts") {
      const before = await once(REF, seed);
      if ("failed" in before) wrong = [...wrong, { id: "ref", what: before.failed }];
      else {
        const said = new Map((before.notes ?? []).map((note) => JSON.parse(note) as [string, string[]]));
        const gone = new Set(before.refused.map(({ id }) => id));
        for (const note of now.notes ?? []) {
          const [id, lines] = JSON.parse(note) as [string, string[]];
          const other = said.get(id);
          const at = lines.findIndex((line, index) => line !== other?.[index]);
          if (other !== undefined && at !== -1) wrong.push({ id, what: `differs from the reference\n  then ${other[at]}\n  now  ${lines[at]}` });
        }
        if (set === "first") for (const { id, what } of now.refused) if (!gone.has(id)) wrong.push({ id, what: `NEWLY REFUSED ${what}` });
      }
      now.notes = [];
    }
    const isBytes = set.startsWith("bytes");
    const before = isBytes || (wrong.length === 0 && now.refused.length === 0) ? undefined : await once(OLD, seed, [...wrong, ...now.refused].map(({ id }) => id));
    const oldSays = (id: string): string => {
      if (before === undefined) return "";
      if ("failed" in before) return `no result: ${before.failed.slice(0, 200)}`;
      const refusal = before.refused.find((other) => other.id === id);
      if (refusal) return `refused: ${refusal.what.slice(0, 160)}`;
      const fault = before.wrong.find((other) => other.id === id);
      return fault ? `wrong too: ${fault.what.split("\n")[0]!.slice(0, 200)}` : "right";
    };
    findings = wrong.map((finding) => ({ ...finding, old: oldSays(finding.id) }));
    if (!isBytes && set !== "first") for (const { id, what } of now.refused) if (oldSays(id) === "right" && !/THE SAME ID|have the same id/.test(what)) findings.push({ id, what: `NEWLY REFUSED ${what}`, old: "right" });
  }
  const result = { name, set, engine, mode, seed, seconds: Math.round((Date.now() - start) / 1000), ...now, findings };
  writeFileSync(`${OUT}/${name}.json`, JSON.stringify(result, null, 1));
  console.log(name, `${result.seconds} s`, "failed" in now ? `NO RESULT ${now.failed}` : `${now.total} cases, ${now.right} right, ${findings.length} findings, ${now.refused.length} refused ${(now.notes ?? []).join(" ")}`);
  for (const { id, what, old } of findings) console.log(`  ${id} [on 0.10.0: ${old || "-"}] ${what}`);
};
const queue = [...seeds];
await Promise.all(Array.from({ length: Number(process.env.SIDE ?? 2) }, async () => { for (let seed = queue.shift(); seed !== undefined; seed = queue.shift()) await one(seed); }));
