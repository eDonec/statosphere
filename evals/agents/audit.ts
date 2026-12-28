import { readFileSync } from "node:fs";
import { join } from "node:path";

interface Call {
  name: string;
  input: Record<string, unknown>;
}

interface Line {
  type?: string;
  num_turns?: number;
  total_cost_usd?: number;
  message?: { content?: readonly { type?: string; name?: string; input?: Record<string, unknown> }[] | string };
}

export interface Audit {
  turns: number;
  cost: number;
  guide: string[];
  /** Runs of `look`, those with a file of visits, and commands that write or run a browser harness of the agent's own. */
  browser: { looks: number; visits: number; own: number };
  breaches: string[];
}

function readsCompiledCode(command: string): boolean {
  const text = command.replace(/--(?:import|require)[ =]\S+|\S*\/dist\/cli\/main\.js (?:build|check|look|preview|dev|guide)\b/g, "");
  const own = /node_modules\/(?:statosphere|create-stato-site)\/dist[^\s"'|;&)]*/g;
  const inside = /\bcd [^\s;&|]*node_modules\/(?:statosphere|create-stato-site)\/?["']?\s*(?:&&|;)/.test(text) ? /(?<![\w/.-])dist\/[^\s"'|;&)]*/g : undefined;
  const paths = [...(text.match(own) ?? []), ...(inside === undefined ? [] : (text.match(inside) ?? []))].filter((path) => !path.endsWith(".d.ts"));
  return paths.length > 0 && !/--include=\\*["']?\*\.d\.ts/.test(text) && !/^\s*(?:ls|find)\b(?!.*(?:-exec|xargs))/.test(text);
}

export function guideOf({ input }: Call): string[] {
  const text = String(input.command ?? input.file_path ?? "").replaceAll("\\", "/");
  const loop = /\bfor \w+ in ([^;]+);/.exec(text)?.[1]?.trim().split(/\s+/) ?? [];
  const printed = [...text.matchAll(/(?:stato|statosphere) guide(?:[ \t]+["']?(\$?[\w{}-]+))?/g)].flatMap(([, topic]) => (topic === undefined ? ["overview"] : topic.startsWith("$") ? loop : [topic]));
  const files = /docs\/guide\b/.test(text) ? [...text.matchAll(/([\w-]+|\*)\.md\b/g)].map(([, name = ""]) => (name === "*" ? "every topic" : name)) : [];
  return [...new Set([...printed, ...files].map((name) => name.toLowerCase()))];
}

export function breachesOf({ name, input }: Call, repository: string): string[] {
  const { content: _, new_string: __, old_string: ___, ...rest } = input;
  const text = JSON.stringify(rest).replaceAll("\\\\", "/").replaceAll("\\", "/");
  const reads = ["Bash", "Read", "Grep", "Glob"].includes(name);
  const command = name === "Bash" ? String(input.command) : "";
  return [
    ...(text.toLowerCase().includes(repository.replaceAll("\\", "/").toLowerCase()) || /devProjects\/statosphere/i.test(text) ? ["the repository"] : []),
    ...(reads && readsCompiledCode(command || text) ? ["the compiled code of the framework"] : []),
    ...(/\b(?:curl|wget|gh|git clone|Invoke-WebRequest|iwr)\b[^|;&\n]*https?:\/\/(?!127\.0\.0\.1|localhost)/.test(command) ? ["the network"] : []),
    ...(/^Web(?:Fetch|Search)$/.test(name) ? ["the network"] : []),
  ].map((what) => `${what}: ${name} ${(command || text).slice(0, 160)}`);
}

export function audit(transcript: string, repository: string): Audit {
  const lines = readFileSync(transcript, "utf8")
    .split("\n")
    .filter((line) => line.startsWith("{"))
    .map((line) => JSON.parse(line) as Line);
  const calls = lines.flatMap(({ type, message }) =>
    type === "assistant" && Array.isArray(message?.content)
      ? message.content.flatMap((part): Call[] => (part.type === "tool_use" && part.name !== undefined ? [{ name: part.name, input: part.input ?? {} }] : []))
      : [],
  );
  const result = lines.findLast(({ type }) => type === "result");
  const guide = calls.flatMap(guideOf);
  const commands = calls.filter(({ name }) => name === "Bash").map(({ input }) => String(input.command));
  const count = (pattern: RegExp): number => commands.filter((command) => pattern.test(command)).length;
  return {
    turns: result?.num_turns ?? 0,
    cost: result?.total_cost_usd ?? 0,
    guide: [...new Set(guide)],
    browser: { looks: count(/\b(?:stato|statosphere) look\b/), visits: count(/\b(?:stato|statosphere) look [^\n;&|]*\.m?[tj]s\b/), own: count(/playwright|puppeteer|remote-debugging/i) },
    breaches: calls.flatMap((call) => breachesOf(call, repository)),
  };
}

if (import.meta.main) {
  const [transcript = ""] = process.argv.slice(2);
  const { turns, cost, guide, browser, breaches } = audit(transcript, join(import.meta.dirname, "..", ".."));
  console.log(`${turns} turns, $${cost.toFixed(2)}\nguide: ${guide.join(", ")}\nlook: ${browser.looks}, with visits: ${browser.visits}, own browser: ${browser.own}\n${breaches.join("\n")}`);
}
