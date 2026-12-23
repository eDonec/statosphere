import type { DiagnosticDefinition } from "./index.ts";

const ss2050 = {
  code: "SS2050",
  severity: "error",
  message: (context: string, stack: readonly string[], outside: boolean) =>
    `\`${stack.at(-1) ?? "A component"}\` uses the context \`${context}\`, and no \`<${context}.Provider>\` is around it.\n${
      outside ? `It is inside the component that provides \`${context}\`, but not inside its \`<${context}.Provider>\`.\n` : ""
    }The components down to it, outermost first: \`${stack.join(" > ")}\`.`,
  fix: (context: string, _stack: readonly string[], outside: boolean) =>
    outside
      ? `Move it inside \`<${context}.Provider>\`, or put that element around everything that uses \`${context}\`.`
      : `Render it inside \`<${context}.Provider value={…}>\`; a provider in the root layout reaches every page.`,
} satisfies DiagnosticDefinition<[context: string, stack: readonly string[], outside: boolean]>;

export default ss2050;
