import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, extname, join, resolve } from "node:path";
import { build } from "../src/build/index.ts";
import { type Diagnostic, type DiagnosticCode, type DiagnosticDefinition, definitions, format } from "../src/compiler/diagnostics/index.ts";
import { openEmitter } from "../test/helpers/emit.ts";
import { copySite, removeSite, repoRoot } from "../test/helpers/site.ts";

interface Sample {
  file: string;
  at: string;
  args: readonly unknown[];
}

// Codes a build does not report, and one whose byte count depends on the zlib of the Node that builds.
const samples: Readonly<Partial<Record<DiagnosticCode, Sample>>> = {
  SS2060: { file: "src/pages/index.tsx", at: "export default function Index", args: ["component", "Index", 172, 20, 0] },
  SS4001: { file: "example.tsx", at: `\`\${n} \${navigator.userAgent}\``, args: ["0 Node.js/24", "0 Mozilla/5.0"] },
  SS4002: { file: "example.tsx", at: "$effect(() => {", args: ["Loop"] },
  SS4003: { file: "example.tsx", at: "!open}", args: ["flex"] },
  SS4004: { file: "example.tsx", at: "<div onClick={() => n++}>", args: ["Note"] },
  SS4005: { file: "example.tsx", at: "people.map", args: ["1"] },
  SS4006: { file: "example.tsx", at: "$resource(() => load(), { initial: [\"Ada\"] })", args: ["names"] },
};

const groups: readonly (readonly [string, string, string])[] = [
  ["1", "Compile errors", "The compiler reports these for one file, in `stato build`, `stato check` and `stato dev`. Two of them, `SS1120` and `SS1320`, need the rendered page, so `stato check` does not report them."],
  ["2", "Build errors", "These are found when pages are discovered, rendered and written."],
  ["3", "Warnings", "A warning does not stop a build."],
  ["4", "Checks in the browser", "`stato dev` runs these in the page while you use it, and prints them in the overlay and the terminal. A build has none of them."],
];

const fixtures = join(repoRoot, "fixtures", "diagnostics");
const read = (path: string): string => readFileSync(path, "utf8").replaceAll("\r\n", "\n");

function meanings(): Map<string, string> {
  const rows = read(join(repoRoot, "SPEC.md")).matchAll(/^\| `(SS\d{4})` \| (.+?) *\|$/gm);
  return new Map([...rows].map(([, code = "", text = ""]) => [code, text.replace(/ ?\((\[[\d.]+\]\(#[^)]*\))\)/g, "").replace(/, \[[\d.]+\]\(#[^)]*\)/g, "")]));
}

function printed(diagnostic: Diagnostic, source: string): string {
  return format(diagnostic, source)
    .replace(/\n {2}Docs: .*\n$/, "")
    .replaceAll(`${diagnostic.code}/trigger.tsx`, "example.tsx")
    .trimEnd();
}

interface Example {
  file: string;
  source: string;
  text: string;
  accepted: string | undefined;
}

async function reported(folder: string, code: DiagnosticCode, single: ReadonlyMap<string, Diagnostic>): Promise<Diagnostic> {
  const sample = samples[code];
  if (sample !== undefined) {
    const { message, fix, severity } = definitions.get(code) as DiagnosticDefinition;
    const project = existsSync(join(folder, "trigger"));
    const source = read(project ? join(folder, "trigger", sample.file) : join(folder, "trigger.tsx"));
    const start = source.indexOf(sample.at);
    if (start === -1) throw new Error(`${sample.at} is not in the fixture of ${code}.`);
    return { code, severity, file: sample.file, start, end: start + sample.at.length, message: message(...sample.args), ...(fix === undefined ? {} : { fix: fix(...sample.args) }) };
  }
  const known = single.get(code);
  if (known !== undefined) return known;
  const name = `diagnostics-doc-${code}`;
  try {
    const { diagnostics } = await build({ root: copySite(name, join(folder, "trigger")) });
    const found = diagnostics.find((diagnostic) => diagnostic.code === code);
    if (found === undefined) throw new Error(`The fixture of ${code} does not report it.`);
    return found;
  } finally {
    removeSite(name);
  }
}

async function exampleOf(code: DiagnosticCode, single: ReadonlyMap<string, Diagnostic>): Promise<Example> {
  const folder = join(fixtures, code.toLowerCase());
  const project = existsSync(join(folder, "trigger"));
  const diagnostic = await reported(folder, code, single);
  const path = (side: string): string => (project ? join(folder, side, diagnostic.file) : join(folder, `${side}.tsx`));
  const source = existsSync(path("trigger")) ? read(path("trigger")) : "";
  const near = existsSync(path("near-miss")) ? read(path("near-miss")) : undefined;
  return { file: diagnostic.file, source, text: printed(diagnostic, source), accepted: near === source ? undefined : near };
}

function compileSingles(codes: readonly DiagnosticCode[]): Map<string, Diagnostic> {
  const files = Object.fromEntries(
    codes.filter((code) => samples[code] === undefined && existsSync(join(fixtures, code.toLowerCase(), "trigger.tsx"))).map((code) => [`${code}/trigger.tsx`, read(join(fixtures, code.toLowerCase(), "trigger.tsx"))]),
  );
  const emitter = openEmitter("diagnostics-doc", files);
  try {
    return new Map(
      Object.keys(files).map((path) => {
        const [found] = emitter.emit(path, { file: "example.tsx" }).diagnostics;
        if (found === undefined) throw new Error(`${path} reports nothing.`);
        return [found.code, found];
      }),
    );
  } finally {
    emitter.close();
    removeSite("diagnostics-doc");
  }
}

const block = (language: string, text: string): string => `\`\`\`${language}\n${text.trimEnd()}\n\`\`\``;

async function generate(): Promise<string> {
  const codes = [...definitions.keys()].sort();
  const known = meanings();
  const single = compileSingles(codes);
  const out = [
    "# Diagnostics",
    "",
    "Every error and warning StatoSphere prints with an `SS` code, with an example that causes it. A code keeps its meaning from one version to the next.",
    "",
    "This page is generated from the compiler's own messages and tests by `scripts/gen-diagnostics-doc.ts`. Do not edit it by hand.",
  ];
  for (const [digit, title, intro] of groups) {
    out.push("", `## ${title}`, "", intro);
    for (const code of codes.filter((candidate) => candidate[2] === digit)) {
      const { file, source, text, accepted } = await exampleOf(code, single);
      out.push("", `### ${code}`, "", `${known.get(code)}.`);
      if (source !== "") out.push("", block(extname(file).slice(1), source));
      out.push("", block("text", text));
      if (accepted !== undefined) out.push("", "This is accepted:", "", block(extname(file).slice(1), accepted));
    }
  }
  return `${out.join("\n")}\n`;
}

const output = resolve(process.argv[2] ?? join(repoRoot, "docs", "reference", "diagnostics.md"));
const text = await generate();
mkdirSync(dirname(output), { recursive: true });
writeFileSync(output, text);
