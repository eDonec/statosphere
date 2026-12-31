import type { DiagnosticDefinition } from "./index.ts";

export interface Held {
  props: readonly string[];
  tag: string;
  spread: boolean;
  base: string;
  own: boolean;
}

const inTag = ({ tag, spread, base }: Held, prop: string, value: string): string => `\`<${tag} ${spread ? `{...${base}} ` : ""}${prop}={${value}}>\``;
const isNamed = (base: string): boolean => /^[\w$.]+$/.test(base);

const ss2026 = {
  code: "SS2026",
  severity: "error",
  message: (component: string, held: Held & { prop: string }) =>
    `The object \`${held.base}\`, ${held.spread ? "spread on" : "read for"} \`<${held.tag}>\` in \`<${component}>\`, holds a function at \`${held.prop}\` in this use.\nThe browser calls \`${held.prop}\`, and has no function that an object of the build holds.`,
  fix: (component: string, held: Held & { prop: string }) =>
    held.own
      ? `Give it to \`<${component}>\` as a prop of its own, \`${held.prop}={…}\`, and hand that on${held.spread ? " beside the object" : ""}: ${inTag(held, held.prop, held.prop)}.`
      : `Give it by its name, beside the object: ${inTag(held, held.prop, isNamed(held.base) ? `${held.base}.${held.prop}` : "…")}.`,
} satisfies DiagnosticDefinition<[component: string, held: Held & { prop: string }]>;

export default ss2026;
