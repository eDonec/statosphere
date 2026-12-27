import type { DiagnosticDefinition } from "./index.ts";

const ss1001 = {
  code: "SS1001",
  severity: "error",
  message: (name: string, tag?: string) =>
    tag !== undefined
      ? `\`${name}\` is a live component and returns \`<${tag}>\`, whose component the compiler cannot find.\nThe script of \`${name}\` starts the component it returns, so the compiler has to know which one that is.`
      : `\`${name}\` is a live component and must return one HTML element.\nThe root element is where the instance lives: the compiler writes its id there and the script attaches to it.`,
  fix: (_name: string, tag?: string) => (tag === undefined ? "Wrap what it returns in one element, for example `<div>…</div>`." : `<div><${tag} … /></div>`),
} satisfies DiagnosticDefinition<[name: string, tag?: string]>;

export default ss1001;
