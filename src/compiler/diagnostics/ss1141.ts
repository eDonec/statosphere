import type { DiagnosticDefinition } from "./index.ts";

const handlerFor = (name: string): string => {
  const prop = name.split(".").at(-1) ?? name;
  return `on${prop.charAt(0).toUpperCase()}${prop.slice(1)}Change`;
};

const ss1141 = {
  code: "SS1141",
  severity: "error",
  message: (name: string) =>
    `The live prop \`${name}\` is assigned in the component that receives it.\nIts value belongs to the parent, and the next push would replace it.`,
  fix: (name: string) =>
    `Take a handler from the parent, call it with the new value, such as \`${handlerFor(name)}(…)\`, and let the parent assign its own state. Or keep what this component changes in a \`$state\` of its own, or share the value through a live context or a store.`,
} satisfies DiagnosticDefinition<[name: string]>;

export default ss1141;
