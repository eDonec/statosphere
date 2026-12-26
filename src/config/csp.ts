import type { CspDirectives } from "./define.ts";

export const defaultPolicy: CspDirectives = {
  "default-src": "'self'",
  "script-src": "'self'",
  "style-src": "'self'",
  "style-src-attr": "'unsafe-inline'",
  "img-src": "'self' data:",
  "connect-src": "'self'",
  "base-uri": "'none'",
  "form-action": "'self'",
  "object-src": "'none'",
};

// `'self'` is the host of the page, and the files of a library may have another.
export function policyFor(assets: string): CspDirectives {
  if (assets.startsWith("/")) return defaultPolicy;
  const { origin } = new URL(assets);
  const from = ["default-src", "script-src", "style-src", "img-src"].map((name) => [name, `${defaultPolicy[name]} ${origin}`]);
  return { ...defaultPolicy, ...Object.fromEntries(from) };
}

const scriptDirectives: ReadonlySet<string> = new Set(["default-src", "script-src", "script-src-elem", "script-src-attr"]);

export const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null && !Array.isArray(value);

export function policyProblem(value: unknown): string | undefined {
  if (value === false) return undefined;
  if (!isRecord(value)) return "must be an object of directives, or false for no policy";
  for (const [name, sources] of Object.entries(value)) {
    if (!/^[a-z][a-z-]*$/.test(name)) return `has no directive "${name}": a directive is written in lower case, such as "connect-src"`;
    if (sources === false) continue;
    if (typeof sources !== "string") return `takes a string or false for "${name}"`;
    if (!/^[\x20-\x7e]*$/.test(sources) || /[;,]/.test(sources)) return `has a "${name}" with a character no directive can hold: its sources are separated by spaces`;
    if (scriptDirectives.has(name) && /'unsafe-inline'/i.test(sources)) {
      return `has 'unsafe-inline' in "${name}", which browsers ignore beside a hash; the build allows each inline script by its hash, and csp: false writes no policy`;
    }
  }
  return undefined;
}
