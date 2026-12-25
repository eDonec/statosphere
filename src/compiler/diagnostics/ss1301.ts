import type { DiagnosticDefinition } from "./index.ts";

const ss1301 = {
  code: "SS1301",
  severity: "error",
  message: (tag: string, _item: string) =>
    `The row \`<${tag}>\` of this list has no \`key\`.\nThe key names the row, so the build can check that no two rows are the same one.`,
  fix: (tag: string, item: string) => `<${tag} key={${item}.id}>, with any string or number that no other row has in the place of \`${item}.id\`.`,
} satisfies DiagnosticDefinition<[tag: string, item: string]>;

export default ss1301;
