import { readFileSync } from "node:fs";
import { basename } from "node:path";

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
  breaches: string[];
}

export function breachesOf({ name, input }: Call, repository: string): string[] {
  const { content: _, new_string: __, old_string: ___, ...rest } = input;
  const text = JSON.stringify(rest).replaceAll("\\\\", "/").replaceAll("\\", "/");
  const reads = ["Bash", "Read", "Grep", "Glob"].includes(name);
  const command = name === "Bash" ? String(input.command) : "";
  return [
    ...(text.toLowerCase().includes(repository.replaceAll("\\", "/").toLowerCase()) || /devProjects\/statosphere/i.test(text) ? ["the repository"] : []),
    ...(reads && /node_modules\/(?:statosphere|create-stato-site)\/dist/.test(text) ? ["the compiled code of the framework"] : []),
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
  const guide = calls.flatMap(({ input }) => [...String(input.command ?? "").matchAll(/(?:stato|statosphere) guide(?: ([\w-]+))?/g)].map(([, topic]) => topic ?? "overview"));
  return {
    turns: result?.num_turns ?? 0,
    cost: result?.total_cost_usd ?? 0,
    guide: [...new Set(guide)],
    breaches: calls.flatMap((call) => breachesOf(call, repository)),
  };
}

if (import.meta.main) {
  const [transcript = ""] = process.argv.slice(2);
  const { turns, cost, guide, breaches } = audit(transcript, basename(process.cwd()));
  console.log(`${turns} turns, $${cost.toFixed(2)}\nguide: ${guide.join(", ")}\n${breaches.join("\n")}`);
}
