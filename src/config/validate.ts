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

const plugins: Check = (value) => {
  const message = "must be an array of esbuild plugins, each an object with a string name and a setup function";
  if (!Array.isArray(value)) return message;
  return value.every((plugin) => isRecord(plugin) && typeof plugin.name === "string" && typeof plugin.setup === "function")
    ? undefined
    : message;
};

const checks: Readonly<Record<string, Check>> = {
  site: anOrigin,
  base: aString,
  srcDir: aString,
  outDir: aString,
  publicDir: aString,
  assetsDir: aString,
  urls: oneOf("directory", "file"),
  css: oneOf("split", "site"),
  target: aString,
  links: oneOf("error", "warn", "off"),
  esbuildPlugins: plugins,
};

const later: Readonly<Record<string, string>> = {
  scripts: "M7",
  entry: "M7",
  csp: "M7",
  budgets: "M7",
  redirects: "M7",
  load: "M3",
  speculation: "M7",
};

function refuse(option: string, reason: string): never {
  throw new Error(`Config option "${option}" ${reason}.`);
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
  return resolved as unknown as ResolvedConfig;
}
