import type { DiagnosticDefinition } from "./index.ts";

const ss1200 = {
  code: "SS1200",
  severity: "error",
  message: (attribute: string, _name?: string) =>
    `\`${attribute}\` must be an inline function or the name of a function.\nThe compiler attaches what it can find by its name or see in place, and the value of any other expression may change.`,
  fix: (attribute: string, name?: string) => (name === undefined ? `${attribute}={() => …}` : `Call it in a function written in place: \`${attribute}={() => ${name}()}\`, or \`(event) => ${name}(event)\` where it reads the event.`),
} satisfies DiagnosticDefinition<[attribute: string, name?: string]>;

export default ss1200;
