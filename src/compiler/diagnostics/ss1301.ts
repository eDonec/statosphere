import type { DiagnosticDefinition } from "./index.ts";

const ss1301 = {
  code: "SS1301",
  severity: "error",
  message: (tag: string, _item: string, _key?: string) =>
    `The row \`<${tag}>\` of this list has no \`key\`.\nThe key names the row, so the build can check that no two rows are the same one.`,
  fix: (tag: string, item: string, key?: string) =>
    key === undefined
      ? `Give \`<${tag}>\` a \`key\` that is a string or a number, taken from \`${item}\`, that no other row has.`
      : `<${tag} key={${key}}>${key === item ? `, if no two rows have the same \`${item}\`.` : ""}`,
} satisfies DiagnosticDefinition<[tag: string, item: string, key?: string]>;

export default ss1301;
