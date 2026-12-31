import { publicPath } from "../compiler/plugin.ts";
import { type Manifest, immutable } from "./manifest.ts";

const encoded = (path: string): string => path.split("/").map((part) => encodeURIComponent(part).replaceAll("*", "%2A")).join("/");

function headers({ files }: Manifest, { base, assetsDir }: { base: string; assetsDir: string }): string {
  const root = publicPath(base);
  const rules: [path: string, headers: string[]][] = [];
  const listed = Object.entries(files);
  const whole = listed.every(([file, { cache }]) => cache === immutable || !file.startsWith(`${assetsDir}/`));
  if (whole && listed.some(([, { cache }]) => cache === immutable)) rules.push([`${root}${encoded(assetsDir)}/*`, [`Cache-Control: ${immutable}`]]);
  for (const [file, { cache, csp }] of listed) {
    if (whole && cache === immutable) continue;
    const path = root + encoded(file.replace(/(^|\/)index\.html$/, "$1"));
    rules.push([path, [`Cache-Control: ${cache}`, ...(csp === undefined ? [] : [`Content-Security-Policy: ${csp}`])]]);
  }
  return rules.map(([path, lines]) => `${path}\n${lines.map((line) => `  ${line}\n`).join("")}`).join("");
}

// These hosts compare the path as it is written, and no folder is left that would add the slash.
function redirects({ redirects: all }: Manifest, { urls }: { urls: "directory" | "file" }): string {
  const formsOf = (from: string): string[] => (urls === "file" || from.endsWith(".html") ? [from] : [from, from.endsWith("/") ? from.slice(0, -1) : `${from}/`]);
  return all.flatMap(({ from, to, status }) => formsOf(from).map((path) => `${path} ${to} ${status}\n`)).join("");
}

export const hostFiles = {
  headers: { path: "_headers", write: headers },
  redirects: { path: "_redirects", write: redirects },
} as const;

export type HostFile = keyof typeof hostFiles;
