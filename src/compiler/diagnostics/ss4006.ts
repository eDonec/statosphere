import type { DiagnosticDefinition } from "./index.ts";

const ss4006 = {
  code: "SS4006",
  severity: "warning",
  message: (name: string) =>
    `The fetcher of \`${name}\` returned without reading \`signal\`.\nA new request ends the one before it through that signal, so this one would run to its end with nobody waiting for its answer.`,
  fix: (_name: string) => "Take `signal` from the argument and pass it on, as in `({ signal }) => fetch(url, { signal })`, before the first `await`.",
} satisfies DiagnosticDefinition<[name: string]>;

export default ss4006;
