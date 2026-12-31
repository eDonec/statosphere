import type { DiagnosticDefinition } from "./index.ts";

interface Copied {
  name: string;
  reader: { name: string; file: string; component: string };
  change: { file: string; line: number; component: string };
  isBefore: boolean;
  isSure: boolean;
  by: "build" | "program" | "imports";
  isLeftOut?: boolean;
}

const inBrowser = ({ reader, change, isBefore }: Copied): readonly [typeof reader | typeof change, typeof reader | typeof change] => (isBefore ? [change, reader] : [reader, change]);

const started = (one: Copied): string => {
  const { reader, change } = one;
  const [first, then] = inBrowser(one);
  if (!one.isSure) return `In the browser \`<${reader.component}>\` brings the one and \`<${change.component}>\` the other, and on this page they do not surely start in that order`;
  if (first.component === then.component) return `In the browser the script of \`<${first.component}>\` runs both, ${first.file} first`;
  return `In the browser the script of \`<${first.component}>\`, with ${first.file}, starts before that of \`<${then.component}>\``;
};

const ss2027 = {
  code: "SS2027",
  severity: "error",
  message: (one: Copied) => {
    const { name, reader, change, isBefore, isSure, by, isLeftOut } = one;
    const other = isSure && reader.component === change.component ? "another module" : "a script of another component";
    const ran = `${by === "imports" ? "The imports run" : `The ${by} ran`} ${reader.file} ${isBefore ? "before" : "after"} line ${change.line} of ${change.file}.`;
    const why = isLeftOut === true ? "\nThe build leaves out an import that only client code needs, so the other imports of the page decided its order." : "";
    return `\`${reader.name}\` takes \`${name}\` as its module loads, and ${other} changes it, before or after.\n${ran} ${started(one)}, so \`${reader.name}\` may be another value there.${why}`;
  },
  fix: (one: Copied) => {
    const { name, reader, isLeftOut } = one;
    const [first, then] = inBrowser(one);
    const read = `ead \`${name}\` where it is used, in the component or in a function, and not in \`${reader.name}\` as the module loads. Or declare \`${name}\` with its final value.`;
    return isLeftOut === true ? `Import ${first.file} and then ${then.file} in the page or its layout, above the components, so that the build runs them in that order too. Or r${read}` : `R${read}`;
  },
} satisfies DiagnosticDefinition<[one: Copied]>;

export default ss2027;
