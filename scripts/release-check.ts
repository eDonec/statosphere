import { readFileSync } from "node:fs";
import { join } from "node:path";
import { definitions } from "../src/compiler/diagnostics/index.ts";
import { docsLink } from "../src/compiler/diagnostics/print.ts";
import { repoRoot } from "../test/helpers/site.ts";

export function versionOf(tag: string, version: string): string {
  if (tag !== `v${version}`) throw new Error(`The tag is "${tag}" and package.json has ${version}, so the tag has to be v${version}.`);
  return version;
}

export function notesOf(changelog: string, version: string): string {
  const section = changelog.split(/^## /m).find((part) => /^\S+/.exec(part)?.[0] === version);
  const notes = section?.slice(section.indexOf("\n")).trim() ?? "";
  if (notes === "") throw new Error(`CHANGELOG.md has no section for ${version}, or an empty one.`);
  return notes;
}

export function dateOf(changelog: string, version: string): string {
  const date = changelog.split("\n").find((line) => line.startsWith(`## ${version} (`))?.match(/\((\d{4}-\d{2}-\d{2})\)$/)?.[1];
  if (date === undefined) throw new Error(`The section of ${version} in CHANGELOG.md has no date, as in "## ${version} (2027-01-31)".`);
  return date;
}

export async function unpublished(links: ReadonlyMap<string, string>): Promise<string[]> {
  const found = await Promise.all(
    [...links].map(async ([code, link]) => {
      const response = await fetch(link, { signal: AbortSignal.timeout(30_000) });
      const page = await response.text();
      if (!response.ok) return `${code}  ${link}  ${response.status}`;
      return page.includes(code) ? undefined : `${code}  ${link}  does not name ${code}`;
    }),
  );
  return found.filter((line) => line !== undefined);
}

if (import.meta.main) {
  const read = (path: string): string => readFileSync(join(repoRoot, path), "utf8").replaceAll("\r\n", "\n");
  const { version } = JSON.parse(read("package.json")) as { version: string };
  const changelog = read("CHANGELOG.md");
  const notes = notesOf(changelog, versionOf(process.argv[2] ?? `v${version}`, version));
  dateOf(changelog, version);
  const missing = await unpublished(new Map([...definitions.keys()].map((code) => [code, docsLink(code)])));
  if (missing.length > 0) throw new Error(`${missing.length} of ${definitions.size} diagnostics link to a page that is not published:\n${missing.join("\n")}`);
  process.stdout.write(`${notes}\n`);
}
