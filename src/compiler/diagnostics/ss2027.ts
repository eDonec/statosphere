import type { DiagnosticDefinition } from "./index.ts";

interface Copied {
  name: string;
  reader: { name: string; file: string; component: string };
  change: { file: string; line: number; component: string };
  isBefore: boolean;
}

const ss2027 = {
  code: "SS2027",
  severity: "error",
  message: ({ name, reader, change, isBefore }: Copied) =>
    `\`${reader.name}\` takes \`${name}\` as its module loads, and a script of another component changes it, before or after.\nThe imports run ${reader.file} ${isBefore ? "before" : "after"} line ${change.line} of ${change.file}. In the browser \`<${reader.component}>\` brings the one and \`<${change.component}>\` the other, and on this page they do not surely start in that order, so \`${reader.name}\` may be another value there.`,
  fix: ({ name, reader }: Copied) => `Read \`${name}\` where it is used, in the component or in a function, and not in \`${reader.name}\` as the module loads. Or declare \`${name}\` with its final value.`,
} satisfies DiagnosticDefinition<[one: Copied]>;

export default ss2027;
