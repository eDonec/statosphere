import type { DiagnosticDefinition } from "./index.ts";

const ss1141 = {
  code: "SS1141",
  severity: "error",
  message: (name: string) =>
    `The live prop \`${name}\` is assigned in the component that receives it.\nIts value belongs to the parent, and the next push would replace it.`,
  fix: (name: string) =>
    `Keep what this component changes in a \`$state\` of its own, or share the value through a live context or a store.`,
} satisfies DiagnosticDefinition<[name: string]>;

export default ss1141;
