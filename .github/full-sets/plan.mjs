import { readFileSync } from "node:fs";

export const { only } = JSON.parse(readFileSync(new URL("random.json", import.meta.url), "utf8"));
const engines = ["chromium", "firefox", "webkit"];
const from = (first, count) => Array.from({ length: count }, (_, at) => first + at);
const run = (set, engine, mode, count, seeds) => ({ set, engine, mode, count, seeds });

export const jobs = [
  { name: "bytes", engine: "none", runs: [run("bytes-handed", "none", "build", 200, from(96, 10)), run("bytes-pages", "none", "build", 220, [901, 907, 1002, 1003, 1004, 1005])] },
  ...[[5001, 5002], [6001, 6002]].map((seeds, part) => ({ name: `bytes slots ${part + 1}/2`, engine: "none", runs: [run("bytes-pages", "none", "build", 100, seeds)] })),
  { name: "slots chromium", engine: "chromium", runs: [run("slots", "chromium", "build", 100, [1, 2])] },
  ...[0, 1].map((part) => ({ name: `kids single ${part + 1}/2`, engine: "chromium", runs: [run("kids", "chromium", "build", 50, from(0, 64).filter((at) => at % 2 === part).map((at) => `single${at}`))] })),
  { name: "played chromium", engine: "chromium", runs: [run("played", "chromium", "build", 40, [5001, 6001])] },
  ...engines.flatMap((engine) => [
    { name: `handed ${engine}`, engine, runs: [run("handed", engine, "build", 200, from(96, 10)), run("handed", engine, "dev", 200, from(96, 5)), run("handed", engine, "build", 200, [121])] },
    { name: `values ${engine} 1/3`, engine, runs: [run("values", engine, "build", 160, [41, 42, 43])] },
    { name: `values ${engine} 2/3`, engine, runs: [run("values", engine, "build", 160, [51, 52]), run("values", engine, "dev", 160, [41])] },
    { name: `values ${engine} 3/3`, engine, runs: [run("values", engine, "build", 160, [5001, 5002])] },
    ...[0, 1, 2].map((part) => ({ name: `rows ${engine} ${part + 1}/3`, engine, runs: [run("rows", engine, "build", 100, from(851, 12).filter((_, at) => at % 3 === part))] })),
    { name: `rows dev ${engine}`, engine, runs: [run("rows", engine, "dev", 100, [851, 852])] },
    { name: `starts ${engine}`, engine, runs: [run("starts", engine, "build", 100, [1, 2, 3, 4]), run("starts", engine, "dev", 100, [1, 2])] },
    { name: `more ${engine}`, engine, runs: [run("spreads", engine, "build", 100, [1, 2]), run("modules", engine, "build", 100, [1, 2]), run("family", engine, "build", 100, engine === "chromium" ? [1, 2, 3, 4, 5, 6] : [1, 2]), run("legit", engine, "build", 100, engine === "chromium" ? [1, 2, 3, 4] : [1]), run("reads", engine, "build", 105, engine === "chromium" ? [1, 2, 3, 4, 5, 6] : [1, 2]), run("kids", engine, "build", 100, engine === "chromium" ? ["pages", 1, 2, 3, 4, 5, 6] : ["pages", 1, 2, 3])] },
    { name: `order ${engine}`, engine, runs: [run("order", engine, "build", 50, engine === "chromium" ? [1, 2, 3, 4, 5, 6] : [1, 2]), run("order", engine, "dev", 50, [1])] },
    { name: `beside ${engine}`, engine, runs: [run("beside", engine, "build", 50, engine === "chromium" ? [1, 2, 3, 4, 5, 6] : [1, 2]), run("beside", engine, "dev", 50, [1])] },
    { name: `first ${engine}`, engine, runs: [run("first", engine, "build", 20, [4, 24, 44, 64, 84, 104]), run("first", engine, "dev", 20, [4])] },
  ]),
]
  .map((job) => ({ ...job, runs: job.runs.map((one) => ({ ...one, seeds: one.seeds.filter((seed) => only === undefined || only.some((start) => `${one.set}-${one.engine}-${one.mode}-${seed}`.startsWith(start))) })).filter(({ seeds }) => seeds.length > 0) }))
  .filter(({ runs }) => runs.length > 0);
export const names = jobs.flatMap(({ runs }) => runs.flatMap(({ set, engine, mode, seeds }) => seeds.map((seed) => `${set}-${engine}-${mode}-${seed}`)));
if (process.argv[2] === "matrix") console.log(`matrix=${JSON.stringify({ job: jobs.map(({ name }) => name) })}`);
if (process.argv[2] === "commands") for (const { set, engine, mode, count, seeds } of jobs.find(({ name }) => name === process.argv[3]).runs) console.log(set, engine, mode, count, ...seeds);
