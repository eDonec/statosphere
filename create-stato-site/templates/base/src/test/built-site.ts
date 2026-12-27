import assert from "node:assert/strict";
import { globSync, readFileSync } from "node:fs";

export function builtPages(): string[] {
  return globSync("**/*.html", { cwd: "dist" })
    .map((path) => path.replaceAll("\\", "/"))
    .sort();
}

export function readPage(path: string): string {
  return readFileSync(`dist/${path}`, "utf8");
}

export function assertComplete(html: string): void {
  assert.match(html, /<html lang="en"/);
  assert.match(html, /<title>[^<]+<\/title>/);
  assert.equal(html.match(/<h1[ >]/g)?.length, 1);
}
