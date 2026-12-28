import { existsSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";

const root = join(import.meta.dirname, "..");
const declared = /^(?:export )?(?:default )?(?:async )?(?:function\*?|const|let|class|interface|type|enum) ([\w$]+)/gm;

export function notesFor(notes: string, path: string, source: string): string {
  const parts = path.split("/");
  const named = parts.at(-1) === "index.ts" ? parts.slice(-2).join("/") : (parts.at(-1) ?? path);
  const names = [...source.matchAll(declared)].flatMap(([, name = ""]) => (name.length > 3 ? [name] : []));
  const isAbout = (bullet: string): boolean => {
    const spans = [...bullet.matchAll(/`([^`]+)`/g)].map(([, span = ""]) => span);
    return spans.some((span) => span === named || span.endsWith(`/${named}`) || names.some((name) => span === name || span.startsWith(`${name}(`)));
  };
  return notes
    .split(/^(?=## )/m)
    .slice(1)
    .flatMap((section) => {
      const [title = ""] = section.split("\n", 1);
      const bullets = section.match(/^- .*(?:\n {2,}.*)*/gm)?.filter(isAbout) ?? [];
      return bullets.length === 0 ? [] : [`${title}\n\n${bullets.join("\n")}\n`];
    })
    .join("\n");
}

if (import.meta.main) {
  const [file] = process.argv.slice(2);
  if (file === undefined || !existsSync(file)) {
    console.error(file === undefined ? "Give a file: npm run notes -- src/build/finalise.ts" : `There is no file ${file}.`);
    process.exitCode = 1;
  } else {
    const path = relative(root, file).replaceAll("\\", "/");
    const found = notesFor(readFileSync(join(root, "docs/code-notes.md"), "utf8"), path, readFileSync(file, "utf8"));
    console.log(found === "" ? `docs/code-notes.md says nothing about ${path}.` : found);
  }
}
