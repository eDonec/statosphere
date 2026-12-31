import { deepEqual, doesNotMatch, equal, match } from "node:assert/strict";
import { describe, it } from "node:test";
import { stripVTControlCharacters } from "node:util";
import type { Report } from "../src/build/report.ts";
import { type BuildOutput, isColoured, liveOutput, lookOf, shortWarnings, sizeText, summary, timeText } from "../src/cli/build-output.ts";
import type { Diagnostic } from "../src/compiler/diagnostics/index.ts";

const terminal = (columns = 100) => {
  const written: string[] = [];
  return { isTTY: true, columns, write: (text: string) => written.push(text), written };
};
const budget = { limit: 1000, largest: 500, at: "/" };
const page = { url: "/", file: "index.html", htmlBytes: 1, htmlGzipBytes: 1, scriptBytes: 5, scriptGzipBytes: 5, chunks: [], captures: [], captureGzipBytes: 0 };
const report: Report = { pages: [page, { ...page, scriptBytes: 0 }], budgets: { component: { limit: 1000, largest: 0, at: null }, pageJs: { ...budget, largest: 1500 }, pageHtml: budget, captures: budget } };
const warning = (at: number, code = "SS2060"): Diagnostic => ({ code, severity: "warning", file: `src/${at}.tsx`, start: 0, end: 1, message: `The page ${at} is 1.5 kB. More of it.`, fix: "Less." }) as Diagnostic;

function ended(run: (output: BuildOutput) => void): string[] {
  const stream = terminal();
  run(liveOutput(stream, lookOf(false)));
  return stream.written.filter((text) => text.endsWith("\n")).map((text) => stripVTControlCharacters(text).trimEnd().replace(/^\r/, ""));
}

describe("what stato build prints", () => {
  it("leaves a line for each step that ended", () => {
    const lines = ended(({ progress, end }) => {
      progress("config");
      progress("read", 1);
      progress("read", 1200);
      progress("render", 0, 1);
      progress("render", 1, 1);
      end(true);
    });
    deepEqual(lines.map((line) => line.replace(/\s+\d+ ms$/, "").replace(/\s{2,}/g, "  ")), ["  ✓ Read the config", "  ✓ Read the modules  1,200 modules", "  ✓ Rendered the pages  1 page"]);
  });

  it("keeps the step that runs where an earlier one is told of again", () => {
    const lines = ended(({ progress, end }) => {
      progress("follow");
      progress("read", 3);
      progress("follow");
      end(true);
    });
    equal(lines.length, 1);
  });

  it("names the step in which the build failed", () => {
    const lines = ended(({ progress, end }) => {
      progress("styles");
      end(false);
    });
    match(lines[0] ?? "", /✗ Building the stylesheets/);
  });

  it("draws the step that runs over itself, fits the terminal and gives the streams back", () => {
    const own = [process.stdout.write, process.stderr.write];
    const wide = terminal();
    const { progress, end } = liveOutput(wide, lookOf(false));
    progress("render", 5, 10);
    end(true);
    match(stripVTControlCharacters(wide.written.join("")), /\r {2}\S Rendering the pages {2}━{12}─{12} {2}5\/10/);
    match(wide.written.join(""), /✓ Rendered the pages .*\n/);
    deepEqual([process.stdout.write, process.stderr.write], own);
    equal(wide.written.at(-1), "\x1b[?25h");
    const narrow = terminal(20);
    const small = liveOutput(narrow, lookOf(false));
    small.progress("follow");
    equal(stripVTControlCharacters(narrow.written.at(-1) ?? "").trimStart().length <= 18, true);
    small.end(true);
  });

  it("shortens warnings only where there are more than three, by their code", () => {
    const short = (count: number) => shortWarnings([...Array.from({ length: count }, (_, at) => warning(at)), warning(9, "SS3020")], ({ file }) => `${file}:1:1`, lookOf(false));
    equal(short(2), undefined);
    const text = short(3) ?? "";
    match(text, /! SS2060 {2}3 warnings {2}npx statosphere guide SS2060\n {4}The page 0 is 1\.5 kB\.\n {6}src\/0\.tsx:1:1/);
    match(text, /! SS3020 {2}1 warning /);
    doesNotMatch(text, /More of it/);
  });

  it("ends with the pages and the largest value of each budget", () => {
    const text = summary(report, { ms: 1234, outDir: "dist", warnings: 4 }, lookOf(false));
    match(text, /Built dist in 1\.2 s, with 4 warnings/);
    match(text, /Pages +2 {2}1 with script/);
    match(text, /Most script on a page +1\.5 kB {2}over 1\.0 kB with gzip, \//);
    match(text, /Largest page +500 B {2}of 1\.0 kB/);
    doesNotMatch(text, /Largest component/);
  });

  it("colours a terminal unless NO_COLOR is set", () => {
    const stream = terminal();
    deepEqual([isColoured(stream, {}), isColoured(stream, { NO_COLOR: "1" }), isColoured(stream, { TERM: "dumb" }), isColoured({ ...stream, isTTY: false }, {})], [true, false, false, false]);
    equal(lookOf(true).good("a"), "\x1b[32ma\x1b[39m");
    deepEqual([timeText(12), timeText(1500), timeText(61_000), sizeText(999), sizeText(2_500_000)], ["12 ms", "1.5 s", "1 min 1 s", "999 B", "2.5 MB"]);
  });
});
