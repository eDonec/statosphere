import { mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { basename, dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { toTailwind } from "./utilities.ts";

export const starters = ["static", "interactive", "routes", "store"] as const;
export const styles = ["css", "tailwind"] as const;
export const managers = ["npm", "pnpm", "yarn", "bun"] as const;

export type Starter = (typeof starters)[number];
export type Style = (typeof styles)[number];
export type Manager = (typeof managers)[number];

export interface Choices {
  name: string;
  starter: Starter;
  style: Style;
  tests: boolean;
  manager: Manager;
}

const templates = fileURLToPath(new URL("../templates/", import.meta.url));

const versions = {
  statosphere: "^0.10.0",
  tailwindcss: "^4.3.5",
  "@tailwindcss/postcss": "^4.3.5",
  postcss: "^8.5.35",
  "@types/node": "^22",
  "@types/jsdom": "^28.0.3",
  jsdom: "^28.1.0",
};

const json = (value: unknown): string => `${JSON.stringify(value, null, 2)}\n`;

const pick = (names: readonly (keyof typeof versions)[]): Record<string, string> => Object.fromEntries([...names].sort().map((name) => [name, versions[name]]));

export function packageName(folder: string): string {
  const name = folder.normalize("NFKD").replace(/\p{M}/gu, "").toLowerCase().replace(/[^a-z0-9-]+/g, "-").replace(/^-+|-+$/g, "");
  return name === "" ? "stato-site" : name;
}

const titleOf = (name: string): string => {
  const words = name.replaceAll("-", " ");
  return words[0]?.toUpperCase() + words.slice(1);
};

function manifest({ name, starter, style, tests }: Choices): string {
  const dev = [
    ...(style === "tailwind" ? (["tailwindcss", "@tailwindcss/postcss", "postcss"] as const) : []),
    ...(tests || style === "tailwind" ? (["@types/node"] as const) : []),
    ...(tests && starter !== "static" ? (["@types/jsdom", "jsdom"] as const) : []),
  ];
  return json({
    name,
    private: true,
    type: "module",
    scripts: {
      dev: "stato dev",
      check: "stato check",
      build: "stato build",
      preview: "stato preview",
      ...(tests ? { test: 'stato build && node --import statosphere/register --test "src/**/*.test.tsx"' } : {}),
    },
    dependencies: pick(["statosphere"]),
    ...(dev.length > 0 ? { devDependencies: pick(dev) } : {}),
  });
}

function tsconfig({ style, tests }: Choices): string {
  return json({
    compilerOptions: {
      jsx: "preserve",
      jsxImportSource: "statosphere",
      types: tests || style === "tailwind" ? ["statosphere", "node"] : ["statosphere"],
      module: "esnext",
      moduleResolution: "bundler",
      strict: true,
      skipLibCheck: true,
      paths: { "@/*": ["./src/*"] },
    },
  });
}

export const runs = (manager: Manager, script: string): string => (manager === "npm" && script !== "test" ? `npm run ${script}` : manager === "bun" ? `bun run ${script}` : `${manager} ${script}`);

function readme(choices: Choices): string {
  const { name, manager, tests } = choices;
  const rows = [
    ["dev", "Serves the site and applies each edit to the open page"],
    ["check", "Reports type errors and compiler errors"],
    ["build", "Writes the site to `dist/`"],
    ["preview", "Serves `dist/`"],
    ...(tests ? [["test", "Builds the site and tests its components and pages"]] : []),
  ];
  return `# ${titleOf(name)}

A site built with [StatoSphere](https://www.statosphere.dev).

| Command | Does |
| ------- | ---- |
${rows.map(([script = "", does]) => `| \`${runs(manager, script)}\` | ${does} |`).join("\n")}

Set the address of the site in \`stato.config.ts\` before you put it online. The [docs](https://www.statosphere.dev/docs) cover the rest.
`;
}

const execs: Readonly<Record<Manager, string>> = { npm: "npx", pnpm: "pnpm exec", yarn: "yarn", bun: "bunx" };

function agents({ manager, tests }: Choices): string {
  const guide = `${execs[manager]} statosphere guide`;
  return `This is a StatoSphere site: JSX and TypeScript compiled to HTML, not React.
Run \`${guide}\` before you write code, and \`${guide} <topic or code>\` for a topic it lists or an error you get. That and the types are the whole documentation; the dist folder of the package is the compiler and explains nothing more.
After each edit run \`${runs(manager, "check")}\`${tests ? ` and \`${runs(manager, "test")}\`` : ""}.
`;
}

const settings: Readonly<Record<Manager, Record<string, string>>> = {
  npm: {},
  pnpm: { "pnpm-workspace.yaml": "packages:\n  - \".\"\nallowBuilds:\n  esbuild: true\nonlyBuiltDependencies:\n  - esbuild\n" },
  yarn: { "yarn.lock": "", ".yarnrc.yml": "nodeLinker: node-modules\n" },
  bun: {},
};

function layer(folder: string): [string, string][] {
  const root = join(templates, folder);
  return readdirSync(root, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) => {
      const path = join(entry.parentPath, entry.name);
      const target = path.slice(root.length + 1).replaceAll("\\", "/");
      return [target.replace(/^_gitignore$/, ".gitignore"), readFileSync(path, "utf8").replaceAll("\r\n", "\n")];
    });
}

const isTest = (path: string): boolean => /\.test\.tsx$|^src\/test\//.test(path);

export function siteFiles(choices: Choices): Map<string, string> {
  const { name, starter, style, tests } = choices;
  const files = new Map(["base", ...starters.slice(0, starters.indexOf(starter) + 1)].flatMap(layer));
  if (starter === "interactive") for (const path of ["src/components/card.tsx", "src/components/card.test.tsx"]) files.delete(path);
  if (starter === "routes" || starter === "store") files.delete("src/guides.ts");
  if (!tests) for (const path of files.keys()) if (isTest(path)) files.delete(path);
  if (style === "tailwind") {
    for (const [path, text] of files) {
      if (path.endsWith(".css")) files.delete(path);
      else if (path.endsWith(".tsx") && !isTest(path)) files.set(path, toTailwind(text));
    }
  }
  for (const [path, text] of layer(`css/${style === "css" ? "plain" : "tailwind"}`)) files.set(path, text);
  for (const [path, text] of files) files.set(path, text.replaceAll("__TITLE__", titleOf(name)).replaceAll("__NAME__", name));
  files.set("package.json", manifest(choices)).set("tsconfig.json", tsconfig(choices)).set("README.md", readme(choices)).set("AGENTS.md", agents(choices)).set("CLAUDE.md", "@AGENTS.md\n");
  for (const [path, text] of Object.entries(settings[choices.manager])) files.set(path, text);
  return files;
}

export function writeSite(folder: string, choices: Choices): void {
  for (const [path, text] of siteFiles(choices)) {
    const file = join(folder, path);
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, text, { flag: "wx" });
  }
}

export const nameOf = (folder: string): string => packageName(basename(folder));
