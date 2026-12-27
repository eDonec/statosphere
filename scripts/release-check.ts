import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { listFiles } from "../src/build/write.ts";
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
      return page.toLowerCase().includes(code.toLowerCase()) ? undefined : `${code}  ${link}  does not name ${code}`;
    }),
  );
  return found.filter((line) => line !== undefined);
}

const read = (path: string): string => readFileSync(join(repoRoot, path), "utf8").replaceAll("\r\n", "\n");

export function guideFiles(): Map<string, Record<string, string>> {
  const folder = "examples/guides";
  const filesOf = (name: string) => listFiles(join(repoRoot, folder, name)).map((path) => path.replaceAll("\\", "/"));
  return new Map(readdirSync(join(repoRoot, folder)).map((name) => [name, Object.fromEntries(filesOf(name).map((path) => [path, read(`${folder}/${name}/${path}`)]))]));
}

export function missingFrom(page: string, files: Readonly<Record<string, string>>): string[] {
  const shown = new Set([...page.matchAll(/^(`{3,})\w*\n([\s\S]*?)\n\1$/gm)].map(([, , code = ""]) => code.trimEnd()));
  return Object.keys(files).filter((path) => !shown.has((files[path] ?? "").trimEnd()));
}

export function linksOf(readme: string, site: string): Map<string, string> {
  return new Map([...readme.matchAll(/\[([^\]]+)\]\((https:[^)\s]+)\)/g)].map(([, text = "", link = ""]): [string, string] => [text, link]).filter(([, link]) => link.startsWith(`${site}/`)));
}

async function staleGuides(site: string): Promise<string[]> {
  const found = await Promise.all(
    [...guideFiles()].map(async ([name, files]) => {
      const link = `${site}/docs/${name}`;
      const response = await fetch(`${link}.md`, { signal: AbortSignal.timeout(30_000) });
      if (!response.ok) return [`${link}  ${response.status}`];
      return missingFrom(await response.text(), files).map((path) => `${link}  does not show examples/guides/${name}/${path}`);
    }),
  );
  return found.flat();
}

if (import.meta.main) {
  const { version, homepage } = JSON.parse(read("package.json")) as { version: string; homepage: string };
  const changelog = read("CHANGELOG.md");
  const notes = notesOf(changelog, versionOf(process.argv[2] ?? `v${version}`, version));
  dateOf(changelog, version);
  const pages = new Map([...[...definitions.keys()].map((code): [string, string] => [code, docsLink(code)]), ...linksOf(read("README.md"), homepage)]);
  const missing = [...(await unpublished(pages)), ...(await staleGuides(homepage))];
  if (missing.length > 0) throw new Error(`The site is not ready for ${version}:\n${missing.join("\n")}`);
  process.stdout.write(`${notes}\n`);
}
