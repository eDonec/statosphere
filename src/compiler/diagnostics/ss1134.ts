import type { DiagnosticDefinition } from "./index.ts";

const ss1134 = {
  code: "SS1134",
  severity: "error",
  message: (what: string, _bare?: string, jsx?: boolean, row?: string) =>
    `${row === undefined ? "Client code" : `The component \`${row}\`, which runs in the browser because a client-list row uses it,`} reaches ${what}, which exists only at build time.\n${jsx === true ? "JSX becomes HTML at build time, and client code never creates HTML." : "This code is bundled for the browser, where Node modules and `process` do not exist."}`,
  fix: (_what: string, bare?: string, jsx?: boolean, row?: string) => {
    if (row !== undefined) return `Read the value in the component that owns the list, and pass it to \`${row}\` as a prop.`;
    if (jsx === true) return "Write the JSX in the component's `return` and show or hide it with a `hidden` binding; client code cannot create HTML.";
    return bare === undefined
      ? "Read the value into a local in the component body; it is then captured into the page."
      : `Install a package named \`${bare}\` that runs in the browser (\`npm install ${bare}\`), or remove the import from client code.`;
  },
} satisfies DiagnosticDefinition<[what: string, bare?: string, jsx?: boolean, row?: string]>;

export default ss1134;
