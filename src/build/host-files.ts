import { publicPath } from "../compiler/plugin.ts";
import { type Manifest, immutable } from "./manifest.ts";

const encoded = (path: string): string => path.split("/").map((part) => encodeURIComponent(part).replaceAll("*", "%2A")).join("/");

function headers({ files }: Manifest, { base, assetsDir }: { base: string; assetsDir: string }): string {
  const root = publicPath(base);
  const rules: [path: string, headers: string[]][] = [];
  if (Object.values(files).some(({ cache }) => cache === immutable)) rules.push([`${root}${encoded(assetsDir)}/*`, [`Cache-Control: ${immutable}`]]);
  for (const [file, { cache, csp }] of Object.entries(files)) {
    if (cache === immutable) continue;
    const path = root + encoded(file.replace(/(^|\/)index\.html$/, "$1"));
    rules.push([path, [`Cache-Control: ${cache}`, ...(csp === undefined ? [] : [`Content-Security-Policy: ${csp}`])]]);
  }
  return rules.map(([path, lines]) => `${path}\n${lines.map((line) => `  ${line}\n`).join("")}`).join("");
}

export const hostFiles = {
  headers: { path: "_headers", write: headers },
  redirects: { path: "_redirects", write: ({ redirects }: Manifest) => redirects.map(({ from, to, status }) => `${from} ${to} ${status}\n`).join("") },
} as const;

export type HostFile = keyof typeof hostFiles;
