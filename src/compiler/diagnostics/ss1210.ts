import type { DiagnosticDefinition } from "./index.ts";

const ss1210 = {
  code: "SS1210",
  severity: "error",
  message: (tag: string, kind: "component" | "element") =>
    kind === "component"
      ? `\`load\` is on \`<${tag}>\`, which is a static component.\nIt has no client code, so there is no script whose loading \`load\` could decide.`
      : `\`load\` is on the element \`<${tag}>\`, which has no \`use\`.\n\`load\` decides when a script is fetched, and an element has a script only when it carries a behaviour.`,
  fix: (tag: string, kind: "component" | "element") =>
    kind === "component"
      ? `Remove \`load\` from \`<${tag}>\`.`
      : `Remove \`load\` from \`<${tag}>\`, or give the element a behaviour with \`use\`.`,
} satisfies DiagnosticDefinition<[tag: string, kind: "component" | "element"]>;

export default ss1210;
