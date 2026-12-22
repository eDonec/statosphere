import { isAbsolute, posix, relative, resolve, sep, win32 } from "node:path";
import { isDeepStrictEqual } from "node:util";
import { type Defaults, defaults } from "./defaults.ts";
import type { ResolvedConfig } from "./define.ts";

type Check = (value: unknown) => string | undefined;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function oneOf(...choices: readonly string[]): Check {
  return (value) =>
    typeof value === "string" && choices.includes(value)
      ? undefined
      : `must be ${choices.map((choice) => JSON.stringify(choice)).join(" or ")}`;
}

const aString: Check = (value) => (typeof value === "string" ? undefined : "must be a string");

const anOrigin: Check = (value) => {
  if (typeof value !== "string") return "is required and must be an absolute origin such as \"https://example.com\"";
  if (!URL.canParse(value)) return "must be an absolute origin such as \"https://example.com\"";
  const url = new URL(value);
  return url.protocol === "http:" || url.protocol === "https:"
    ? undefined
    : "must be an http or https origin such as \"https://example.com\"";
};

const aBase: Check = (value) => {
  if (typeof value !== "string") return "must be a string";
  return value.startsWith("/") ? undefined : "must be a path prefix starting with \"/\", such as \"/docs/\"";
};

const anAssetsDir: Check = (value) => {
  const inside = "a folder inside outDir, such as \"_stato\"";
  if (typeof value !== "string") return "must be a string";
  if (value === "") return `must not be empty: it is ${inside}`;
  if (posix.isAbsolute(value) || win32.isAbsolute(value)) return `must be a relative path: it is ${inside}`;
  return value.split(/[\\/]/).includes("..") ? `must not have a ".." segment: it is ${inside}` : undefined;
};

const plugins: Check = (value) => {
  const message = "must be an array of esbuild plugins, each an object with a string name and a setup function";
  if (!Array.isArray(value)) return message;
  return value.every((plugin) => isRecord(plugin) && typeof plugin.name === "string" && typeof plugin.setup === "function")
    ? undefined
    : message;
};

const aWorkerCount: Check = (value) =>
  value === "auto" || (Number.isInteger(value) && Number(value) >= 1) ? undefined : 'must be "auto" or a whole number of at least 1';

const loadOptions: Check = (value) => {
  if (!isRecord(value)) return "must be an object with visibleMargin, idleTimeout or both";
  const { visibleMargin = "0px", idleTimeout = 0, ...rest } = value;
  const [unknown] = Object.keys(rest);
  if (unknown !== undefined) return `has no key "${unknown}": its keys are visibleMargin and idleTimeout`;
  if (typeof visibleMargin !== "string" || !/^\s*[+-]?(\d+|\d*\.\d+)(px|%)(\s+[+-]?(\d+|\d*\.\d+)(px|%)){0,3}\s*$/.test(visibleMargin)) {
    return 'takes a visibleMargin of one to four lengths in px or %, such as "200px" or "10% 0px"';
  }
  return Number.isSafeInteger(idleTimeout) && Number(idleTimeout) >= 0 ? undefined : "takes an idleTimeout that is a whole number of milliseconds of at least 0";
};

const checks: Readonly<Record<string, Check>> = {
  site: anOrigin,
  base: aBase,
  srcDir: aString,
  outDir: aString,
  publicDir: aString,
  assetsDir: anAssetsDir,
  urls: oneOf("directory", "file"),
  css: oneOf("split", "site"),
  target: aString,
  links: oneOf("error", "warn", "off"),
  esbuildPlugins: plugins,
  workers: aWorkerCount,
  load: loadOptions,
};

const later: Readonly<Record<string, string>> = {
  scripts: "M7",
  entry: "M7",
  csp: "M7",
  budgets: "M7",
  redirects: "M7",
  speculation: "M7",
};

function refuse(option: string, reason: string): never {
  throw new Error(`Config option "${option}" ${reason}.`);
}

function within(folder: string, path: string): boolean {
  const rel = relative(folder, path);
  return rel === "" || (rel !== ".." && !rel.startsWith(`..${sep}`) && !isAbsolute(rel));
}

export function checkFolders(config: ResolvedConfig, root: string, configFile: string): void {
  const outDir = resolve(root, config.outDir);
  const own = "; the build replaces outDir whole, so it must be a folder of its own such as \"dist\"";
  if (within(outDir, root)) refuse("outDir", `resolves to ${outDir}, the project root or a folder above it${own}`);
  for (const option of ["srcDir", "publicDir"] as const) {
    if (within(outDir, resolve(root, config[option]))) refuse("outDir", `resolves to ${outDir}, which is or holds ${option}${own}`);
  }
  if (within(outDir, resolve(configFile))) refuse("outDir", `resolves to ${outDir}, which holds the config file${own}`);
}

export function validateConfig(value: unknown): ResolvedConfig {
  if (!isRecord(value)) throw new Error("The config must be an object, the default export of stato.config.ts.");
  const filled: Defaults = defaults();
  for (const key of Object.keys(value)) {
    if (!(key in checks) && !(key in later)) refuse(key, "is unknown");
  }
  if (!("site" in value)) refuse("site", "is required: the absolute origin of the site, such as \"https://example.com\"");
  for (const [option, check] of Object.entries(checks)) {
    if (option === "site" || value[option] !== undefined) {
      const reason = check(value[option]);
      if (reason !== undefined) refuse(option, reason);
    }
  }
  for (const [option, milestone] of Object.entries(later)) {
    const given = value[option];
    if (given !== undefined && !isDeepStrictEqual(given, filled[option as keyof Defaults])) {
      refuse(option, `accepts only its default value until ${milestone}, which builds it; remove the option`);
    }
  }
  const resolved: Record<string, unknown> = { site: value.site };
  for (const [option, fallback] of Object.entries(filled)) {
    resolved[option] = value[option] ?? fallback;
  }
  const { visibleMargin, idleTimeout } = (value.load ?? {}) as Partial<Defaults["load"]>;
  resolved.load = { visibleMargin: visibleMargin ?? filled.load.visibleMargin, idleTimeout: idleTimeout ?? filled.load.idleTimeout };
  return resolved as unknown as ResolvedConfig;
}
