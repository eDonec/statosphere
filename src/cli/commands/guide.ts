import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import type { Io } from "../main.ts";

const guideFolder = join(import.meta.dirname, "..", "..", "..", "docs", "guide");

const pagesIn = (folder: string): Map<string, string> =>
  new Map(
    readdirSync(folder)
      .filter((file) => file.endsWith(".md"))
      .sort()
      .map((file) => [file.slice(0, -".md".length), join(folder, file)]),
  );

const read = (path: string): string => readFileSync(path, "utf8").replaceAll("\r\n", "\n").trimEnd();

const howToRead = [
  "Read a topic:  npx statosphere guide <topic>",
  "Read an error: npx statosphere guide SS1102, with the code `stato check` printed. It shows code that is refused and the same code accepted.",
  "List them all: npx statosphere guide errors",
].join("\n");

function overview(topics: ReadonlyMap<string, string>): string {
  const others = [...topics].filter(([name]) => name !== "overview");
  const width = Math.max(0, ...others.map(([name]) => name.length));
  const lines = others.map(([name, path]) => `  ${name.padEnd(width)}  ${read(path).split("\n")[2] ?? ""}`);
  return [read(topics.get("overview") as string), "", "Topics:", "", ...lines, "", howToRead].join("\n");
}

function titleOf(code: string, path: string): string {
  const title = (read(path).split("\n")[0] ?? "").replace(/^#\s*/, "");
  return title.toUpperCase().startsWith(code) ? title.slice(code.length).replace(/^[\s:.-]+/, "") : title;
}

export async function guide(names: readonly string[], io: Io, folder = guideFolder): Promise<number> {
  if (names.length > 1) {
    io.err(`stato guide takes one topic or code, got ${names.length}.`);
    return 1;
  }
  const topics = pagesIn(folder);
  const errors = pagesIn(join(folder, "errors"));
  const name = (names[0] ?? "overview").toLowerCase();
  const page = topics.get(name) ?? errors.get(name);
  if (name === "overview") io.out(overview(topics));
  else if (name === "errors") io.out([...errors].map(([code, path]) => `${code.toUpperCase()}  ${titleOf(code.toUpperCase(), path)}`).join("\n"));
  else if (page !== undefined) io.out(read(page));
  else {
    const known = ["overview", ...[...topics.keys()].filter((topic) => topic !== "overview"), "errors"];
    const near = name.length < 3 ? undefined : [...known, ...errors.keys()].find((other) => other.includes(name) || name.includes(other));
    io.err(`There is no topic or code "${names[0]}".${near === undefined ? "" : ` Did you mean ${errors.has(near) ? near.toUpperCase() : near}?`}\nTopics: ${known.join(", ")}. \`npx statosphere guide errors\` lists the codes.`);
    return 1;
  }
  return 0;
}
