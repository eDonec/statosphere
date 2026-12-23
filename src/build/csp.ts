import type { Diagnostic } from "../compiler/diagnostics/index.ts";
import ss3010 from "../compiler/diagnostics/ss3010.ts";
import type { CspDirectives } from "../config/define.ts";
import { sourceHash } from "../render/context.ts";
import { scan } from "../render/scan.ts";
import type { Usage } from "./protocol.ts";

type Policy = Map<string, string>;
type Kind = "script" | "style";

const headerOnly: ReadonlySet<string> = new Set(["frame-ancestors", "sandbox", "report-uri", "report-to"]);

const policyOf = (csp: CspDirectives): Policy => new Map(Object.entries(csp).flatMap(([name, sources]): [string, string][] => (sources === false ? [] : [[name, sources.trim()]])));

const write = (policy: Policy): string => [...policy].map(([name, sources]) => `${name} ${sources}`.trim()).join("; ");

const allowsInline = (sources: string): boolean => /'unsafe-inline'/i.test(sources);

function allow(policy: Policy, kind: Kind, sources: readonly string[]): void {
  if (sources.length === 0) return;
  const name = [`${kind}-src-elem`, `${kind}-src`, "default-src"].find((candidate) => policy.has(candidate));
  const given = name === undefined ? undefined : (policy.get(name) as string);
  if (name === undefined || given === undefined || allowsInline(given)) return;
  policy.set(name === "default-src" ? `${kind}-src` : name, [given.replace(/^'none'$/i, ""), ...sources].join(" ").trim());
}

export interface PagePolicy {
  meta: string;
  header: string;
}

export function pagePolicy(csp: CspDirectives | false, inline: Usage["inline"], scripts: readonly string[]): PagePolicy | undefined {
  if (csp === false) return undefined;
  const policy = policyOf(csp);
  allow(policy, "script", [...new Set([...scripts.map(sourceHash), ...inline.scripts])]);
  allow(policy, "style", inline.styles);
  return { meta: write(new Map([...policy].filter(([name]) => !headerOnly.has(name)))), header: write(policy) };
}

export function styleAttributeWarning(csp: CspDirectives | false, page: { url: string; html: string; file: string }): Diagnostic | undefined {
  if (csp === false) return undefined;
  const policy = policyOf(csp);
  const sources = policy.get("style-src-attr") ?? policy.get("style-src") ?? policy.get("default-src");
  if (sources === undefined || allowsInline(sources)) return undefined;
  const tag = scan(page.html).tags.find(({ attributes }) => attributes.has("style"));
  if (tag === undefined) return undefined;
  const { code, severity } = ss3010;
  return { code, severity, file: page.file, start: 0, end: 0, message: ss3010.message(page.url, tag.name), fix: ss3010.fix(page.url, tag.name) };
}

const notInDev: ReadonlySet<string> = new Set(["report-uri", "report-to", "sandbox", "upgrade-insecure-requests", "block-all-mixed-content"]);

export function devPolicy(csp: CspDirectives | false): string | undefined {
  if (csp === false) return undefined;
  const policy = new Map([...policyOf(csp)].filter(([name]) => !notInDev.has(name)));
  for (const [name, sources] of policy) if (/^(script|style)-src/.test(name)) policy.set(name, sources.split(/\s+/).filter((source) => !/^'(sha\d+-|nonce-|strict-dynamic|none')/i.test(source)).join(" "));
  allow(policy, "script", ["'self'", "'unsafe-inline'"]);
  allow(policy, "style", ["'self'", "'unsafe-inline'"]);
  if (policy.has("connect-src")) policy.set("connect-src", `'self' ${policy.get("connect-src")?.replace(/^'none'$/i, "")}`.trim());
  return write(policy);
}
