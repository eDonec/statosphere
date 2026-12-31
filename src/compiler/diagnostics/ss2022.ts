import type { DiagnosticDefinition } from "./index.ts";
import { byName } from "./words.ts";

interface Value {
  name: string;
  inProgram?: boolean;
  part?: string | undefined;
  by?: { text: string; line: number; isDeclaration: boolean; beside?: { reader: string; holder: string } | undefined } | undefined;
}

interface Again {
  text: string;
  tag: string;
  prop: string;
  isCalled: boolean;
}

const ofValue = ({ name, inProgram, by }: Value): string => {
  if (by === undefined) return `Client code reads \`${name}\`, which changed ${inProgram === true ? "in the program" : "in the build"} while the modules were loading.\nSome module waits, so it is not known which one changed it. The browser does not run it and has the value as it is declared.`;
  const { text, line, isDeclaration, beside } = by;
  const first = `Client code reads \`${name}\`, which ${text === "" || text.includes("`") ? `the statement in line ${line}` : `\`${text}\` in line ${line}`} changed as the module loaded.`;
  if (beside !== undefined) return `${first}\nThe browser runs it only with a script that needs it, as that of \`<${beside.holder}>\`. Where no such script has started, that of \`<${beside.reader}>\` would have the value from before it.`;
  return `${first}\n${isDeclaration ? `The ${inProgram === true ? "program" : "build"} runs this declaration and the browser does not, since no client code there reads what it declares` : `A statement that stands alone at the top of such a module runs ${inProgram === true ? "in the program" : "at build time"} only`}, so the browser would have the value from before it.`;
};

const ss2022 = {
  code: "SS2022",
  severity: "error",
  message: (one: Value | Again) =>
    "name" in one
      ? ofValue(one)
      : `The function \`${one.text}\`, ${one.isCalled ? `called in \`${one.prop}\` of \`<${one.tag}>\`` : `given to \`<${one.tag}>\` as \`${one.prop}\``}, is not the one that the object is declared with.\nIt was set again while the modules of the build loaded. ${/^on/i.test(one.prop) ? "A handler runs in the browser, which" : `The browser calls \`${one.prop}\` too, and`} has the function of the declaration.`,
  fix: (one: Value | Again) =>
    "name" in one
      ? `Declare \`${one.name}\` with its final value, or let a function make it: \`const ${one.name} = make();\`.${byName(one.part)}`
      : `Declare the object with the function that \`${one.text}\` is to be, and leave out the code that sets it.`,
} satisfies DiagnosticDefinition<[one: Value | Again]>;

export default ss2022;
