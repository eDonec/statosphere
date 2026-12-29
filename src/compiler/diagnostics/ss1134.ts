import type { DiagnosticDefinition } from "./index.ts";

interface Change {
  name: string;
  // The first line of the statement, and where it stands.
  text: string;
  line: number;
  imported: boolean;
}

const reader = (row: string | undefined): string => (row === undefined ? "Client code" : `The component \`${row}\`, which runs in the browser because a client-list row uses it,`);

const ss1134 = {
  code: "SS1134",
  severity: "error",
  message: (what: string, _bare?: string, jsx?: boolean, row?: string, change?: Change) =>
    change !== undefined
      ? `${reader(row)} reads \`${change.name}\`, which ${change.text.includes("`") ? `the statement in line ${change.line}` : `\`${change.text}\` in line ${change.line}`} changes as the module loads.\nA statement that stands alone at the top of such a module runs at build time only, so the browser would have the value from before it.`
      : `${reader(row)} reaches ${what}, which exists only at build time.\n${jsx === true ? "JSX becomes HTML at build time, and client code never creates HTML." : "This code is bundled for the browser, where Node modules and `process` do not exist."}`,
  fix: (_what: string, bare?: string, jsx?: boolean, row?: string, change?: Change) => {
    if (change?.imported === true) return `Write the change in the module that declares \`${change.name}\`, where it runs in the browser too if that module holds no component, or read what you need of the value into a local in the component body.`;
    if (change !== undefined) return `Declare it with its final value, \`const ${change.name} = …;\`, or let a function make it: \`const ${change.name} = make();\`.`;
    if (row !== undefined) return `Read the value in the component that owns the list, and pass it to \`${row}\` as a prop.`;
    if (jsx === true) return "Write the JSX in the component's `return` and show or hide it with a `hidden` binding; client code cannot create HTML.";
    return bare === undefined
      ? "Read the value into a local in the component body; it is then captured into the page."
      : `Install a package named \`${bare}\` that runs in the browser (\`npm install ${bare}\`), or remove the import from client code.`;
  },
} satisfies DiagnosticDefinition<[what: string, bare?: string, jsx?: boolean, row?: string, change?: Change]>;

export default ss1134;
