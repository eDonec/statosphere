import type { DiagnosticDefinition } from "./index.ts";

interface Moves {
  component: string;
  context: string;
  field: string;
  place: string;
}

const ss2020 = {
  code: "SS2020",
  severity: "error",
  message: (found: string, path: string, moves?: Moves) =>
    moves !== undefined
      ? `The field \`${moves.field}\` of \`${moves.context}\` holds a function in this use of \`<${moves.component}>\`, which is not JSON.\nNothing around this use follows state, but another provider does, on this page or another: ${moves.place}. The script of \`${moves.component}\` then takes the first value of each use from the page, which holds it as JSON.`
      : `The value captured here is not JSON: found ${found}${path === "" ? "" : ` at \`${path}\``}.\nIts type allowed it, but the value at build time cannot be written into the page.`,
  fix: (_found: string, _path: string, moves?: Moves) => moves !== undefined ? `Give \`${moves.context}\` a field with the result of \`${moves.field}\` in place of the function, or let a component with state provide it here too.` : "Convert it in the component body before client code reads it.",
} satisfies DiagnosticDefinition<[found: string, path: string, moves?: Moves]>;

export default ss2020;
