import type { DiagnosticDefinition } from "./index.ts";

type Kind = "component" | "element" | "spread";

const ss1210 = {
  code: "SS1210",
  severity: "error",
  message: (tag: string, kind: Kind) => {
    if (kind === "component") return `\`load\` is on \`<${tag}>\`, which is a static component.\nIt has no client code, so there is no script whose loading \`load\` could decide.`;
    const found = kind === "spread" ? "and the spread beside it brought no `use` to this page" : "which has no `use`";
    return `\`load\` is on the element \`<${tag}>\`, ${found}.\n\`load\` decides when a script is fetched, and an element has a script only when it carries a behaviour.`;
  },
  fix: (tag: string, kind: Kind) => {
    if (kind === "component") return `Remove \`load\` from \`<${tag}>\`.`;
    if (kind === "spread") return `Give the object of the spread a behaviour, \`use: menu\`, wherever \`<${tag}>\` is rendered with \`load\`, or pass \`load={undefined}\` where there is none.`;
    return `Remove \`load\` from \`<${tag}>\`, or give the element a behaviour with \`use\`.`;
  },
} satisfies DiagnosticDefinition<[tag: string, kind: Kind]>;

export default ss1210;
